import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton } from '../../components/AppButton';
import { AppHeader } from '../../components/AppHeader';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { DataErrorBanner } from '../../components/DataErrorBanner';
import { EditRoundGroupModal } from '../../components/EditRoundGroupModal';
import { EmptyState } from '../../components/EmptyState';
import { PlayerAvatar } from '../../components/PlayerAvatar';
import { RankingModal } from '../../components/RankingModal';
import { RoundGroupHeader } from '../../components/RoundGroupHeader';
import { ScoreModal, type ScoreModalPlayer } from '../../components/ScoreModal';
import { Colors, Common, FontFamily, MIN_TOUCH, PressedStyle, Radius, Soft } from '../../theme';
import { ranking, totals } from '../../scoring';
import { formatUndoRoundMessage, groupRounds, nextGroupNumber } from '../../roundGroup';
import { useStore } from '../../store';
import type {
  Participant,
  Player,
  Round,
  RoundGroupInput,
  RoundGroupMetadata,
} from '../../types';

const ROW_H = 52;
const HEAD_H = 96;
const LABEL_W = 44;
const MIN_COL_W = 44;
const COMPACT_COL_W = 68;

interface EditTarget {
  roundNumber: number | null;
  playerId?: string;
}

interface HeadCellsProps {
  activeParts: Participant[];
  playerById: Map<string, Player>;
  sessionTotals: Record<string, number>;
  rankOf: Record<string, number>;
  colWidth: number;
  onLayout: (event: LayoutChangeEvent) => void;
}

const HeadCells = memo(function HeadCells({
  activeParts,
  playerById,
  sessionTotals,
  rankOf,
  colWidth,
  onLayout,
}: HeadCellsProps) {
  const compact = colWidth < COMPACT_COL_W;
  return (
    <View style={styles.headCols} onLayout={onLayout}>
      {activeParts.map((part) => {
        const player = playerById.get(part.playerId);
        if (!player) return null;
        const total = sessionTotals[part.playerId] ?? 0;
        const rank = rankOf[part.playerId] ?? 99;
        const isLead = rank === 1;
        return (
          <View
            key={part.playerId}
            accessible
            accessibilityLabel={`${player.name}, total ${total} poin, peringkat ${rank}`}
            style={[styles.headCell, { width: colWidth }, compact && styles.headCellCompact]}>
            <View style={styles.headAvatarWrap}>
              <PlayerAvatar
                name={player.name}
                avatar={player.avatar}
                size={compact ? 24 : 32}
              />
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={[
                  styles.headRank,
                  compact && styles.headRankCompact,
                  isLead ? styles.headRankFirst : styles.headRankRest,
                ]}>
                <Text
                  style={[
                    styles.headRankText,
                    isLead ? styles.headRankTextFirst : styles.headRankTextRest,
                  ]}>
                  #{rank}
                </Text>
              </View>
            </View>
            <Text
              style={[styles.headName, compact && styles.headNameCompact]}
              numberOfLines={1}
              ellipsizeMode="tail">
              {player.name}
            </Text>
            <View style={styles.headPoints}>
              <Text
                numberOfLines={1}
                style={[styles.headTotal, compact && styles.headTotalCompact]}>
                {total}
              </Text>
              {compact ? null : <Text style={styles.headPts}>pts</Text>}
            </View>
          </View>
        );
      })}
    </View>
  );
});

interface RoundLabelsProps {
  rounds: Round[];
  lastRound: number;
}

const RoundLabels = memo(function RoundLabels({ rounds, lastRound }: RoundLabelsProps) {
  return (
    <>
      {rounds.map((round) => {
        const isLatest = round.roundNumber === lastRound;
        return (
          <View key={round.roundNumber} style={styles.labelCell}>
            <View style={[styles.labelPill, isLatest && styles.labelPillLatest]}>
              <Text style={[styles.labelText, isLatest && styles.labelTextLatest]}>
                {round.roundNumber}
              </Text>
            </View>
          </View>
        );
      })}
    </>
  );
});

interface GridRowProps {
  round: Round;
  activeParts: Participant[];
  playerById: Map<string, Player>;
  colWidth: number;
  ongoing: boolean;
  onEditCell: (roundNumber: number, playerId: string) => void;
}

const GridRow = memo(function GridRow({
  round,
  activeParts,
  playerById,
  colWidth,
  ongoing,
  onEditCell,
}: GridRowProps) {
  const best = Math.max(...activeParts.map((p) => round.scores[p.playerId] ?? 0));
  const compact = colWidth < COMPACT_COL_W;
  return (
    <View
      style={[styles.gridRow, round.roundNumber % 2 === 0 && styles.gridRowZebra]}>
      {activeParts.map((part) => {
        const value = round.scores[part.playerId] ?? 0;
        const isBest = value === best && best > 0 && activeParts.length > 1;
        const negative = value < 0;
        const isZero = value === 0;
        const name = playerById.get(part.playerId)?.name ?? '-';
        return (
          <Pressable
            key={part.playerId}
            accessibilityRole="button"
            accessibilityLabel={`Ronde ${round.roundNumber}, ${name}, skor ${value}${
              negative ? ', kena pentung' : ''
            }${!negative && isBest ? ', tertinggi ronde ini' : ''}${
              ongoing ? '. Ketuk untuk ubah.' : ''
            }`}
            accessibilityState={{ disabled: !ongoing }}
            disabled={!ongoing}
            onPress={() => onEditCell(round.roundNumber, part.playerId)}
            style={({ pressed }) => [
              styles.cell,
              { width: colWidth },
              compact && styles.cellCompact,
              pressed && ongoing && styles.cellPressed,
              !ongoing && styles.cellDisabled,
            ]}>
            <Text
              numberOfLines={1}
              style={[
                styles.cellText,
                compact && styles.cellTextCompact,
                !negative && isBest && styles.cellBest,
                negative && styles.cellMinus,
                isZero && !isBest && styles.cellZero,
              ]}>
              {value > 0 ? `+${value}` : `${value}`}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
});

interface MenuRowProps {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  hint: string;
  danger?: boolean;
  onPress: () => void;
}

const MenuRow = memo(function MenuRow({ icon, label, hint, danger, onPress }: MenuRowProps) {
  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [styles.menuRow, pressed && PressedStyle]}>
      <MaterialIcons
        name={icon}
        size={22}
        color={danger ? Colors.danger : Colors.ink}
      />
      <Text style={[styles.menuRowText, danger && styles.menuRowDanger]}>{label}</Text>
      <MaterialIcons name="chevron-right" size={20} color={Colors.muted} />
    </Pressable>
  );
});

export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const sessions = useStore((s) => s.sessions);
  const players = useStore((s) => s.players);
  const loadAll = useStore((s) => s.loadAll);
  const saveRound = useStore((s) => s.saveRound);
  const undoLastRound = useStore((s) => s.undoLastRound);
  const resetSession = useStore((s) => s.resetSession);
  const deleteSession = useStore((s) => s.deleteSession);
  const updateRoundGroup = useStore((s) => s.updateRoundGroup);
  const deleteRoundGroup = useStore((s) => s.deleteRoundGroup);

  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [editGroupNumber, setEditGroupNumber] = useState<number | null>(null);
  const [showRanking, setShowRanking] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [confirmUndo, setConfirmUndo] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const [savingRound, setSavingRound] = useState(false);
  const [savingGroup, setSavingGroup] = useState(false);
  const [deletingGroup, setDeletingGroup] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [headH, setHeadH] = useState(HEAD_H);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { width: windowWidth } = useWindowDimensions();

  useFocusEffect(
    useCallback(() => {
      loadAll().catch(() => undefined);
    }, [loadAll]),
  );

  // Bersihkan timer toast saat unmount agar tidak setState setelah komponen lepas.
  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  const session = sessions.find((s) => s.id === id);
  const activeParts = useMemo(
    () => (session ? session.participants.filter((p) => p.isActive) : []),
    [session],
  );
  const sessionTotals = useMemo(() => (session ? totals(session) : {}), [session]);
  const ranks = useMemo(() => (session ? ranking(session) : []), [session]);
  const rankOf = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of ranks) map[r.playerId] = r.rank;
    return map;
  }, [ranks]);
  const playerById = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const ongoing = session?.status === 'ongoing';
  const sections = useMemo(
    () => (session ? groupRounds(session.rounds, session.groups) : []),
    [session],
  );

  const announce = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ text: message, tone });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  }, []);

  const handleHeadLayout = useCallback((e: LayoutChangeEvent) => {
    const h = Math.ceil(e.nativeEvent.layout.height);
    setHeadH((prev) => (prev === h ? prev : h));
  }, []);

  const openNewRound = useCallback(() => setEditTarget({ roundNumber: null }), []);
  const openEditCell = useCallback(
    (roundNumber: number, playerId: string) => setEditTarget({ roundNumber, playerId }),
    [],
  );
  const openRanking = useCallback(() => setShowRanking(true), []);
  const closeRanking = useCallback(() => setShowRanking(false), []);
  const openMenu = useCallback(() => setShowMenu(true), []);
  const closeMenu = useCallback(() => setShowMenu(false), []);
  const closeScoreModal = useCallback(() => {
    if (!savingRound) setEditTarget(null);
  }, [savingRound]);
  const openEditGroup = useCallback((groupNumber: number) => setEditGroupNumber(groupNumber), []);
  const closeEditGroup = useCallback(() => {
    if (!savingGroup && !deletingGroup) setEditGroupNumber(null);
  }, [deletingGroup, savingGroup]);

  const goNewGame = useCallback(() => {
    setShowMenu(false);
    router.push('/create');
  }, []);
  const goSaved = useCallback(() => {
    setShowMenu(false);
    router.push('/(tabs)/saved');
  }, []);
  const goPlayers = useCallback(() => {
    setShowMenu(false);
    router.push('/(tabs)/players');
  }, []);
  const askUndo = useCallback(() => {
    setShowMenu(false);
    setConfirmUndo(true);
  }, []);
  const askReset = useCallback(() => {
    setShowMenu(false);
    setConfirmReset(true);
  }, []);
  const askDelete = useCallback(() => {
    setShowMenu(false);
    setConfirmDelete(true);
  }, []);

  const handleSaveScores = useCallback(
    async (scores: Record<string, number>, newGroup?: RoundGroupInput) => {
      if (!session || !editTarget || savingRound) return;
      setSavingRound(true);
      const res = await saveRound(session.id, scores, {
        editRoundNumber: editTarget.roundNumber ?? undefined,
        newGroup,
      });
      setSavingRound(false);
      if (res.error) {
        announce(res.error, 'error');
        return;
      }
      setEditTarget(null);
      if (res.completed) {
        setWinner(res.winnerName ?? 'Pemenang');
      } else {
        announce(
          editTarget.roundNumber == null
            ? 'Skor ronde berhasil disimpan.'
            : 'Skor berhasil diubah.',
        );
      }
    },
    [announce, editTarget, saveRound, savingRound, session],
  );

  const handleSaveGroup = useCallback(
    async (metadata: RoundGroupMetadata) => {
      if (!session || editGroupNumber == null || savingGroup || deletingGroup) return;
      setSavingGroup(true);
      const error = await updateRoundGroup(session.id, editGroupNumber, metadata);
      setSavingGroup(false);
      if (error) {
        announce(error, 'error');
        return;
      }
      setEditGroupNumber(null);
      announce('Info babak disimpan.');
    },
    [announce, deletingGroup, editGroupNumber, savingGroup, session, updateRoundGroup],
  );

  const askDeleteGroup = useCallback(() => setConfirmDeleteGroup(true), []);

  const handleDeleteGroup = useCallback(async () => {
    if (!session || editGroupNumber == null || deletingGroup) return;
    const deletedNumber = editGroupNumber;
    const wasCompleted = session.status === 'completed';
    setConfirmDeleteGroup(false);
    setDeletingGroup(true);
    const error = await deleteRoundGroup(session.id, deletedNumber);
    setDeletingGroup(false);
    if (error) {
      announce(error, 'error');
      return;
    }
    setEditGroupNumber(null);
    const latest = useStore.getState().sessions.find((s) => s.id === session.id);
    announce(
      wasCompleted && latest?.status === 'ongoing'
        ? `Babak ${deletedNumber} dihapus. Sesi kembali berjalan.`
        : `Babak ${deletedNumber} dihapus.`,
    );
  }, [announce, deleteRoundGroup, deletingGroup, editGroupNumber, session]);

  const handleUndo = useCallback(async () => {
    if (!session || undoing) return;
    setConfirmUndo(false);
    setUndoing(true);
    const res = await undoLastRound(session.id);
    setUndoing(false);
    if (res.error) {
      announce(res.error, 'error');
      return;
    }
    announce(res.undone ? 'Ronde terakhir dihapus.' : 'Tidak ada ronde untuk dihapus.');
  }, [announce, session, undoing, undoLastRound]);

  const handleResetSession = useCallback(async () => {
    if (!session || undoing) return;
    setConfirmReset(false);
    setUndoing(true);
    const res = await resetSession(session.id);
    setUndoing(false);
    if (res.error) {
      announce(res.error, 'error');
      return;
    }
    announce(res.reset ? 'Sesi direset ke ronde 1.' : 'Tidak ada ronde untuk direset.');
  }, [announce, resetSession, session, undoing]);

  const handleDeleteSession = useCallback(async () => {
    if (!session) return;
    setConfirmDelete(false);
    const error = await deleteSession(session.id);
    if (error) {
      announce(error, 'error');
      return;
    }
    router.replace('/(tabs)/saved');
  }, [announce, deleteSession, session]);

  const modalPlayers = useMemo<ScoreModalPlayer[]>(() => {
    if (!session || !editTarget) return [];
    if (editTarget.playerId != null) {
      return activeParts.flatMap((p) => {
        if (p.playerId !== editTarget.playerId) return [];
        const player = playerById.get(p.playerId);
        if (!player) return [];
        const round = session.rounds.find((r) => r.roundNumber === editTarget.roundNumber);
        return [
          {
            player,
            total: sessionTotals[p.playerId] ?? 0,
            initial: round?.scores[p.playerId] ?? 0,
          },
        ];
      });
    }
    return activeParts.flatMap((p) => {
      const player = playerById.get(p.playerId);
      if (!player) return [];
      return [{ player, total: sessionTotals[p.playerId] ?? 0, initial: 0 }];
    });
  }, [activeParts, editTarget, playerById, session, sessionTotals]);

  if (!session) {
    return (
      <View style={Common.screen}>
        <AppHeader title="Sesi tidak ada" showBack />
        <EmptyState
          icon="history"
          title="Sesi tidak ditemukan"
          description="Sesi ini mungkin sudah dihapus."
        />
      </View>
    );
  }

  const nameOf = (playerId: string) => playerById.get(playerId)?.name ?? '-';
  const paneWidth = Math.max(0, windowWidth - LABEL_W);
  const isWide = windowWidth >= 720;
  const minCol = isWide ? 104 : MIN_COL_W;
  const colWidth = Math.max(minCol, paneWidth / Math.max(1, activeParts.length));
  const lastRound = session.rounds.reduce((m, r) => Math.max(m, r.roundNumber), 0);
  const activeGroup = session.groups[session.groups.length - 1] ?? null;
  const nextGroupNum = nextGroupNumber(session.groups);
  const editGroup =
    editGroupNumber != null
      ? session.groups.find((g) => g.groupNumber === editGroupNumber) ?? null
      : null;

  const editRoundGroupNumber =
    editTarget?.roundNumber != null
      ? session.rounds.find((r) => r.roundNumber === editTarget.roundNumber)?.groupNumber ??
        activeGroup?.groupNumber ??
        1
      : activeGroup?.groupNumber ?? 1;
  const editRoundLabel =
    editTarget?.roundNumber != null
      ? `Ronde ${editTarget.roundNumber} • Babak ${editRoundGroupNumber}${
          editTarget.playerId ? ` • ${nameOf(editTarget.playerId)}` : ''
        }`
      : `Ronde ${session.rounds.length + 1} • Babak ${activeGroup?.groupNumber ?? 1}`;
  const editGroupRoundCount =
    editGroupNumber != null
      ? session.rounds.filter((r) => r.groupNumber === editGroupNumber).length
      : 0;
  const deleteGroupMessage =
    editGroupNumber == null
      ? ''
      : `Babak ${editGroupNumber} beserta ${editGroupRoundCount} ronde dan skornya akan dihapus.${
          session.status === 'completed'
            ? ' Pemenang, status sesi, dan statistik pemain akan dihitung ulang.'
            : ''
        } Tindakan ini tidak bisa dibatalkan.`;

  return (
    <View style={Common.screen}>
      <AppHeader
        title={session.title}
        subtitle={
          ongoing
            ? `Game berjalan • Ronde ${session.rounds.length + 1}`
            : `Selesai • ${session.rounds.length} ronde`
        }
        showBack
      />
      <DataErrorBanner />
      {session.status === 'completed' && session.winnerPlayerId ? (
        <View
          accessible
          accessibilityLabel={`Pemenang ${nameOf(session.winnerPlayerId)}`}
          style={styles.winnerBanner}>
          <MaterialIcons name="emoji-events" size={20} color={Colors.gold} />
          <Text style={styles.winnerBannerText}>
            {nameOf(session.winnerPlayerId)} memenangkan permainan
          </Text>
        </View>
      ) : null}
      <View style={[styles.table, session.rounds.length === 0 && styles.tableEmpty]}>
        <View style={styles.headRow}>
          <View style={[styles.corner, { height: headH }]}>
            <Text style={styles.cornerText}>#</Text>
          </View>
          <View style={styles.rightPane}>
            <HeadCells
              activeParts={activeParts}
              playerById={playerById}
              sessionTotals={sessionTotals}
              rankOf={rankOf}
              colWidth={colWidth}
              onLayout={handleHeadLayout}
            />
          </View>
        </View>
        {session.rounds.length === 0 ? (
          <View style={styles.emptyGrid}>
            <MaterialIcons name="touch-app" size={24} color={Colors.muted} />
            <Text style={styles.emptyGridTitle}>Belum ada ronde</Text>
            <Text style={styles.emptyGridText}>
              {ongoing
                ? 'Ketuk tombol + di bawah untuk input skor ronde 1.'
                : 'Sesi ini belum memiliki skor.'}
            </Text>
          </View>
        ) : (
          <ScrollView style={styles.bodyScroll} showsVerticalScrollIndicator={false}>
            {sections.map((section) => (
              <View key={section.group.groupNumber}>
                <RoundGroupHeader
                  group={section.group}
                  onPress={(group) => openEditGroup(group.groupNumber)}
                />
                <View style={styles.bodyRow}>
                  <View style={styles.leftCol}>
                    <RoundLabels rounds={section.rounds} lastRound={lastRound} />
                  </View>
                  <View style={styles.rightPane}>
                    {section.rounds.map((round) => (
                      <GridRow
                        key={round.roundNumber}
                        round={round}
                        activeParts={activeParts}
                        playerById={playerById}
                        colWidth={colWidth}
                        ongoing={ongoing}
                        onEditCell={openEditCell}
                      />
                    ))}
                  </View>
                </View>
              </View>
            ))}
          </ScrollView>
        )}
      </View>
      {toast ? (
        <View accessibilityLiveRegion="polite" style={styles.toastWrap}>
          <MaterialIcons
            name={toast.tone === 'error' ? 'error-outline' : 'check-circle'}
            size={16}
            color={toast.tone === 'error' ? Colors.danger : Colors.accent}
          />
          <Text style={[styles.toastText, toast.tone === 'error' && styles.toastErrorText]}>
            {toast.text}
          </Text>
        </View>
      ) : null}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 8 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Buka klasemen sementara"
          onPress={openRanking}
          style={({ pressed }) => [styles.barBtn, pressed && PressedStyle]}>
          <MaterialIcons name="leaderboard" size={22} color={Colors.gold} />
          <Text style={styles.barLabel}>Klasemen</Text>
        </Pressable>
        {ongoing ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tambah ronde baru"
            accessibilityHint="Buka form input skor ronde berikutnya"
            onPress={openNewRound}
            style={({ pressed }) => [styles.fab, pressed && PressedStyle]}>
            <MaterialIcons name="add" size={26} color={Colors.onAccent} />
          </Pressable>
        ) : (
          <View style={styles.fabSpacer} />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Buka menu permainan"
          onPress={openMenu}
          style={({ pressed }) => [styles.barBtn, pressed && PressedStyle]}>
          <MaterialIcons name="menu" size={22} color={Colors.ink} />
          <Text style={styles.barLabel}>Menu</Text>
        </Pressable>
      </View>
      {editTarget !== null ? (
        <ScoreModal
          title={editTarget.roundNumber == null ? `Input Skor Ronde ${session.rounds.length + 1}` : 'Ubah Skor'}
          subtitle={editRoundLabel}
          players={modalPlayers}
          saveLabel={editTarget.roundNumber == null ? 'Simpan Skor Ronde' : 'Simpan Perubahan'}
          saving={savingRound}
          nextGroupNumber={editTarget.roundNumber == null ? nextGroupNum : undefined}
          activeGroup={activeGroup}
          previousLocation={activeGroup?.location ?? null}
          onSave={handleSaveScores}
          onClose={closeScoreModal}
        />
      ) : null}
      {editGroup ? (
        <EditRoundGroupModal
          group={editGroup}
          saving={savingGroup}
          deleting={deletingGroup}
          onSave={handleSaveGroup}
          onClose={closeEditGroup}
          onDelete={askDeleteGroup}
        />
      ) : null}
      <RankingModal
        visible={showRanking ? 'ranking' : null}
        ranking={ranks}
        roundCount={session.rounds.length}
        onClose={closeRanking}
      />
      <Modal
        visible={showMenu}
        transparent
        animationType="slide"
        onRequestClose={closeMenu}
        accessibilityViewIsModal>
        <View style={styles.menuOverlay}>
          <View
            accessibilityRole="menu"
            accessibilityLabel="Menu permainan"
            style={[styles.menu, { paddingBottom: insets.bottom + 16 }]}>
            <Text accessibilityRole="header" style={styles.menuTitle}>
              Menu & Pengaturan Game
            </Text>
            <MenuRow
              icon="add-circle"
              label="Game Baru"
              hint="Buat sesi permainan baru"
              onPress={goNewGame}
            />
            <MenuRow
              icon="history"
              label="Daftar Game / Riwayat"
              hint="Lihat semua sesi tersimpan"
              onPress={goSaved}
            />
            <MenuRow
              icon="group"
              label="Daftar Pemain"
              hint="Kelola roster pemain"
              onPress={goPlayers}
            />
            <View
              accessible
              accessibilityLabel="Auto-save aktif. Semua data tersimpan otomatis di perangkat."
              style={styles.autoSave}>
              <MaterialIcons name="cloud-done" size={18} color={Colors.accent} />
              <Text style={styles.autoSaveText}>Auto-save aktif (tersimpan lokal)</Text>
            </View>
            {ongoing && session.rounds.length > 0 ? (
              <MenuRow
                icon="undo"
                label="Hapus Ronde Terakhir"
                hint="Minta konfirmasi dulu"
                danger
                onPress={askUndo}
              />
            ) : null}
            {session.rounds.length > 0 ? (
              <MenuRow
                icon="restart-alt"
                label="Reset Sesi"
                hint="Kosongkan semua ronde dan skor"
                danger
                onPress={askReset}
              />
            ) : null}
            <MenuRow
              icon="delete-outline"
              label="Hapus Sesi Ini"
              hint="Minta konfirmasi dulu"
              danger
              onPress={askDelete}
            />
            <AppButton label="Tutup Menu" variant="ghost" onPress={closeMenu} />
          </View>
        </View>
      </Modal>
      <ConfirmSheet
        visible={confirmUndo}
        title="Hapus Ronde Terakhir?"
        message={formatUndoRoundMessage(session)}
        confirmLabel="Hapus Ronde"
        destructive
        onCancel={() => setConfirmUndo(false)}
        onConfirm={handleUndo}
      />
      <ConfirmSheet
        visible={confirmReset}
        title="Reset Sesi Ini?"
        message="Semua ronde, babak, dan skor akan dihapus, lalu sesi kembali ke ronde 1."
        confirmLabel="Reset Sesi"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={handleResetSession}
      />
      <ConfirmSheet
        visible={confirmDeleteGroup}
        title="Hapus Babak Ini?"
        message={deleteGroupMessage}
        confirmLabel="Hapus Babak"
        destructive
        onCancel={() => setConfirmDeleteGroup(false)}
        onConfirm={handleDeleteGroup}
      />
      <ConfirmSheet
        visible={confirmDelete}
        title="Hapus Sesi Ini?"
        message={`${session.title} beserta semua ronde, babak, dan skor akan dihapus permanen.`}
        confirmLabel="Hapus Sesi"
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={handleDeleteSession}
      />
      <Modal
        visible={winner !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setWinner(null)}
        accessibilityViewIsModal>
        <View style={styles.menuOverlay}>
          <View
            accessibilityRole="alert"
            accessibilityLabel={`Permainan selesai. Pemenang ${winner}`}
            style={styles.winnerSheet}>
            <MaterialIcons name="emoji-events" size={40} color={Colors.gold} />
            <Text accessibilityRole="header" style={styles.winnerTitle}>
              Permainan Selesai
            </Text>
            <Text style={styles.winnerText}>{winner} memenangkan permainan!</Text>
            <View style={styles.winnerActions}>
              <View style={styles.winnerBtn}>
                <AppButton
                  label="Lihat Riwayat"
                  variant="ghost"
                  onPress={() => {
                    setWinner(null);
                    router.replace('/(tabs)/saved');
                  }}
                />
              </View>
              <View style={styles.winnerBtn}>
                <AppButton
                  label="Buat Game Baru"
                  onPress={() => {
                    setWinner(null);
                    router.replace('/create');
                  }}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  winnerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: Soft.goldSoft,
    borderWidth: 1,
    borderColor: Colors.gold,
    borderRadius: Radius.md,
    padding: 12,
  },
  winnerBannerText: { color: Colors.gold, fontFamily: FontFamily.bodySemi, fontSize: 14, flex: 1 },
  table: {
    flex: 1,
    backgroundColor: Colors.card,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  tableEmpty: { minHeight: 180 },
  headRow: { flexDirection: 'row' },
  bodyScroll: { flex: 1 },
  bodyRow: { flexDirection: 'row' },
  leftCol: { width: LABEL_W },
  rightPane: { flex: 1 },
  corner: {
    width: LABEL_W,
    minHeight: HEAD_H,
    backgroundColor: Colors.base,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: Colors.border,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  cornerText: { color: Colors.ink, fontFamily: FontFamily.bodyBold, fontSize: 13 },
  headCols: {
    flexDirection: 'row',
    backgroundColor: Colors.base,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headCell: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    gap: 4,
    minHeight: HEAD_H,
  },
  headCellCompact: { paddingHorizontal: 2 },
  headAvatarWrap: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  headRank: {
    position: 'absolute',
    top: -5,
    right: -10,
    borderRadius: Radius.full,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  headRankCompact: { right: -8 },
  headRankFirst: { backgroundColor: Colors.gold },
  headRankRest: { backgroundColor: Colors.rank },
  headRankText: { fontFamily: FontFamily.bodyBold, fontSize: 11 },
  headRankTextFirst: { color: Colors.coal },
  headRankTextRest: { color: Colors.ink },
  headName: {
    color: Colors.ink,
    fontFamily: FontFamily.bodySemi,
    fontSize: 13,
    flexShrink: 1,
    maxWidth: '100%',
  },
  headNameCompact: { fontSize: 11 },
  headPoints: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 3,
    maxWidth: '100%',
  },
  headTotal: {
    color: Colors.ink,
    fontFamily: FontFamily.display,
    fontSize: 15,
    flexShrink: 1,
  },
  headTotalCompact: { fontSize: 13 },
  headPts: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 11 },
  labelCell: {
    width: LABEL_W,
    height: ROW_H,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.card,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  labelPill: {
    width: 28,
    height: 28,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.raised,
  },
  labelPillLatest: {
    backgroundColor: Soft.goldSoft,
    borderWidth: 1,
    borderColor: Colors.gold,
  },
  labelText: { color: Colors.ink, fontFamily: FontFamily.bodyBold, fontSize: 13 },
  labelTextLatest: { color: Colors.gold },
  gridRow: { flexDirection: 'row' },
  gridRowZebra: { backgroundColor: 'rgba(255, 255, 255, 0.04)' },
  cell: {
    height: ROW_H,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1,
    borderLeftColor: Colors.border,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingHorizontal: 2,
  },
  cellCompact: { paddingHorizontal: 1 },
  cellPressed: { opacity: 0.6 },
  cellDisabled: { opacity: 0.85 },
  cellText: { color: Colors.ink, fontFamily: FontFamily.display, fontSize: 15 },
  cellTextCompact: { fontSize: 13 },
  cellBest: { color: Colors.gold },
  cellMinus: { color: Colors.danger },
  cellZero: { color: Colors.muted },
  emptyGrid: {
    flex: 1,
    minHeight: 180,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 20,
    paddingHorizontal: 16,
  },
  emptyGridTitle: { color: Colors.ink, fontFamily: FontFamily.bodySemi, fontSize: 15 },
  emptyGridText: {
    color: Colors.muted,
    fontFamily: FontFamily.body,
    fontSize: 13,
    textAlign: 'center',
  },
  toastWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 4,
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: Colors.accent,
    borderRadius: Radius.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  toastText: {
    color: Colors.accent,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 13,
    textAlign: 'center',
    flexShrink: 1,
  },
  toastErrorText: { color: Colors.danger },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: Colors.base,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 8,
    marginTop: 'auto',
  },
  barBtn: { alignItems: 'center', gap: 2, minWidth: 72, minHeight: MIN_TOUCH, justifyContent: 'center' },
  barLabel: { color: Colors.muted, fontFamily: FontFamily.bodySemi, fontSize: 11 },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabSpacer: { width: 52 },
  menuOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'flex-end',
  },
  menu: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    borderTopWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    gap: 4,
  },
  menuTitle: { color: Colors.ink, fontFamily: FontFamily.display, fontSize: 17, marginBottom: 8 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingVertical: 8,
  },
  menuRowText: { flex: 1, color: Colors.ink, fontFamily: FontFamily.bodyMedium, fontSize: 15 },
  menuRowDanger: { color: Colors.danger },
  autoSave: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  autoSaveText: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 13 },
  winnerSheet: {
    margin: 24,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.gold,
    borderRadius: Radius.lg,
    padding: 24,
    alignItems: 'center',
    gap: 8,
    alignSelf: 'center',
    maxWidth: 400,
    width: '100%',
  },
  winnerTitle: { color: Colors.ink, fontFamily: FontFamily.display, fontSize: 20 },
  winnerText: {
    color: Colors.gold,
    fontFamily: FontFamily.bodySemi,
    fontSize: 15,
    textAlign: 'center',
  },
  winnerActions: { flexDirection: 'row', gap: 12, marginTop: 12, width: '100%' },
  winnerBtn: { flex: 1 },
});
