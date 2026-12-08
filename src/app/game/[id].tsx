import { useMemo, useRef, useState, useCallback, useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppButton } from '../../components/AppButton';
import { AppHeader } from '../../components/AppHeader';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { DataErrorBanner } from '../../components/DataErrorBanner';
import { EmptyState } from '../../components/EmptyState';
import { GameTable } from '../../components/GameTable';
import { RankingModal } from '../../components/RankingModal';
import { ScoreModal, type ScoreModalPlayer } from '../../components/ScoreModal';
import { useRenderCount } from '../../perf/renderStats';
import { Colors, Common, FontFamily, MIN_TOUCH, Radius, Soft } from '../../theme';
import { ranking, totals } from '../../scoring';
import { useStore } from '../../store';

interface EditTarget {
  roundNumber: number | null;
  playerId?: string;
}

export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const sessions = useStore((s) => s.sessions);
  const players = useStore((s) => s.players);
  const loadAll = useStore((s) => s.loadAll);
  const saveRound = useStore((s) => s.saveRound);
  const undoLastRound = useStore((s) => s.undoLastRound);
  const deleteSession = useStore((s) => s.deleteSession);

  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [showRanking, setShowRanking] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [confirmUndo, setConfirmUndo] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);
  const [savingRound, setSavingRound] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useRenderCount('GameScreen');

  useFocusEffect(
    useCallback(() => {
      loadAll().catch(() => undefined);
    }, [loadAll]),
  );

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const session = sessions.find((s) => s.id === id);
  const activeParts = useMemo(
    () => (session ? session.participants.filter((p) => p.isActive) : []),
    [session],
  );
  const sessionTotals = useMemo(
    () => (session ? totals(session) : {}),
    [session],
  );
  const ranks = useMemo(() => (session ? ranking(session) : []), [session]);
  const rankOf = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of ranks) map[r.playerId] = r.rank;
    return map;
  }, [ranks]);
  const playerById = useMemo(() => {
    const map = new Map<string, (typeof players)[number]>();
    for (const player of players) map.set(player.id, player);
    return map;
  }, [players]);
  const lead = ranks[0];
  const leadPlayer = lead ? playerById.get(lead.playerId) : undefined;
  const ongoing = session?.status === 'ongoing';

  const modalPlayers = useMemo(() => {
    if (!session || !editTarget) return [];
    const round =
      editTarget.roundNumber != null
        ? session.rounds.find((r) => r.roundNumber === editTarget.roundNumber)
        : undefined;
    const parts = editTarget.playerId
      ? activeParts.filter((p) => p.playerId === editTarget.playerId)
      : activeParts;
    const out: ScoreModalPlayer[] = [];
    for (const part of parts) {
      const player = playerById.get(part.playerId);
      if (!player) continue;
      out.push({
        player,
        total: sessionTotals[part.playerId] ?? 0,
        initial: round?.scores[part.playerId] ?? 0,
      });
    }
    return out;
  }, [activeParts, editTarget, playerById, session, sessionTotals]);

  const announce = (message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ text: message, tone });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  };

  const openNewRound = useCallback(() => setEditTarget({ roundNumber: null }), []);
  const openEditCell = useCallback(
    (roundNumber: number, playerId: string) => setEditTarget({ roundNumber, playerId }),
    [],
  );
  const openRanking = useCallback(() => setShowRanking(true), []);
  const closeRanking = useCallback(() => setShowRanking(false), []);
  const closeScoreModal = useCallback(() => {
    if (!savingRound) setEditTarget(null);
  }, [savingRound]);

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

  const handleSaveScores = async (scores: Record<string, number>) => {
    if (!editTarget || savingRound) return;
    setSavingRound(true);
    const res = await saveRound(session.id, scores, editTarget.roundNumber ?? undefined);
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
  };

  const handleUndo = async () => {
    if (undoing) return;
    setConfirmUndo(false);
    setUndoing(true);
    const res = await undoLastRound(session.id);
    setUndoing(false);
    if (res.error) {
      announce(res.error, 'error');
      return;
    }
    announce(res.undone ? 'Ronde terakhir dihapus.' : 'Tidak ada ronde untuk dihapus.');
  };

  const handleDeleteSession = async () => {
    setConfirmDelete(false);
    const error = await deleteSession(session.id);
    if (error) {
      announce(error, 'error');
      return;
    }
    router.replace('/(tabs)/saved');
  };

  const editRoundLabel =
    editTarget?.roundNumber != null
      ? `Ronde ${editTarget.roundNumber}${
          editTarget.playerId
            ? ` • ${playerById.get(editTarget.playerId)?.name ?? 'Pemain'}`
            : ''
        }`
      : `Ronde ${session.rounds.length + 1}`;

  const winnerName = session.winnerPlayerId
    ? playerById.get(session.winnerPlayerId)?.name ?? 'Pemenang'
    : null;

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
        right={
          leadPlayer ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Pemimpin ${leadPlayer.name}, ${lead.total} poin. Buka klasemen.`}
              onPress={openRanking}
              style={({ pressed }) => [styles.leader, pressed && styles.leaderPressed]}>
              <MaterialIcons name="emoji-events" size={18} color={Colors.gold} />
              <Text style={styles.leaderText} numberOfLines={1} ellipsizeMode="tail">
                {leadPlayer.name} ({lead.total})
              </Text>
            </Pressable>
          ) : undefined
        }
      />
      <DataErrorBanner />
      {session.status === 'completed' && session.winnerPlayerId ? (
        <View
          accessible
          accessibilityLabel={`Pemenang ${winnerName}`}
          style={styles.winnerBanner}>
          <MaterialIcons name="emoji-events" size={20} color={Colors.gold} />
          <Text style={styles.winnerBannerText}>{winnerName} memenangkan permainan</Text>
        </View>
      ) : null}
      <View style={styles.gridHint}>
        <View style={styles.gridHintLeft}>
          <MaterialIcons name="touch-app" size={15} color={Colors.accent} />
          <Text style={styles.gridHintText}>
            {ongoing ? 'Ketuk sel ronde untuk edit skor' : 'Mode lihat saja — sesi sudah selesai'}
          </Text>
        </View>
        <View style={styles.gridHintPill}>
          <Text style={styles.gridHintPillText}>{activeParts.length} Pemain</Text>
        </View>
      </View>
      <GameTable
        session={session}
        players={players}
        activeParts={activeParts}
        sessionTotals={sessionTotals}
        rankOf={rankOf}
        ongoing={ongoing}
        onEditCell={openEditCell}
      />
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: Colors.gold }]} />
          <Text style={styles.legendText}>Tertinggi ronde</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: Colors.danger }]} />
          <Text style={styles.legendText}>Pentung / Minus</Text>
        </View>
        <Text style={styles.legendText}>{session.rounds.length} Ronde</Text>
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
          style={styles.barBtn}>
          <MaterialIcons name="leaderboard" size={22} color={Colors.gold} />
          <Text style={styles.barLabel}>Klasemen</Text>
        </Pressable>
        {ongoing ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tambah ronde baru"
            accessibilityHint="Buka form input skor ronde berikutnya"
            onPress={openNewRound}
            style={styles.fab}>
            <MaterialIcons name="add" size={26} color={Colors.onAccent} />
          </Pressable>
        ) : (
          <View style={styles.fabSpacer} />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Buka menu permainan"
          onPress={() => setShowMenu(true)}
          style={styles.barBtn}>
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
          onSave={handleSaveScores}
          onClose={closeScoreModal}
        />
      ) : null}
      {showRanking ? (
        <RankingModal
          visible="ranking"
          ranking={ranks}
          roundCount={session.rounds.length}
          onClose={closeRanking}
        />
      ) : null}
      <Modal
        visible={showMenu}
        transparent
        animationType="slide"
        onRequestClose={() => setShowMenu(false)}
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
              onPress={() => {
                setShowMenu(false);
                router.push('/create');
              }}
            />
            <MenuRow
              icon="history"
              label="Daftar Game / Riwayat"
              hint="Lihat semua sesi tersimpan"
              onPress={() => {
                setShowMenu(false);
                router.push('/(tabs)/saved');
              }}
            />
            <MenuRow
              icon="group"
              label="Daftar Pemain"
              hint="Kelola roster pemain"
              onPress={() => {
                setShowMenu(false);
                router.push('/(tabs)/players');
              }}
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
                onPress={() => {
                  setShowMenu(false);
                  setConfirmUndo(true);
                }}
              />
            ) : null}
            <MenuRow
              icon="delete-outline"
              label="Hapus Sesi Ini"
              hint="Minta konfirmasi dulu"
              danger
              onPress={() => {
                setShowMenu(false);
                setConfirmDelete(true);
              }}
            />
            <AppButton label="Tutup Menu" variant="ghost" onPress={() => setShowMenu(false)} />
          </View>
        </View>
      </Modal>
      <ConfirmSheet
        visible={confirmUndo}
        title="Hapus Ronde Terakhir?"
        message={`Ronde ${session.rounds.length} beserta semua skornya akan dihapus. Tindakan ini tidak bisa dibatalkan.`}
        confirmLabel="Hapus Ronde"
        destructive
        onCancel={() => setConfirmUndo(false)}
        onConfirm={handleUndo}
      />
      <ConfirmSheet
        visible={confirmDelete}
        title="Hapus Sesi Ini?"
        message={`${session.title} beserta semua ronde skornya akan dihapus permanen.`}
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

function MenuRow({
  icon,
  label,
  hint,
  danger,
  onPress,
}: {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  hint: string;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={styles.menuRow}>
      <MaterialIcons
        name={icon}
        size={22}
        color={danger ? Colors.danger : Colors.ink}
      />
      <Text style={[styles.menuRowText, danger && styles.menuRowDanger]}>{label}</Text>
      <MaterialIcons name="chevron-right" size={20} color={Colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  leader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: Colors.gold,
    borderRadius: Radius.md,
    paddingHorizontal: 10,
    minHeight: MIN_TOUCH,
    maxWidth: '38%',
    flexShrink: 1,
  },
  leaderPressed: { opacity: 0.7 },
  leaderText: { color: Colors.gold, fontFamily: FontFamily.bodySemi, fontSize: 12, flexShrink: 1 },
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
  gridHint: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  gridHintText: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 12, flexShrink: 1 },
  gridHintLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  gridHintPill: {
    backgroundColor: Soft.accentSoft,
    borderWidth: 1,
    borderColor: Colors.accent,
    borderRadius: Radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  gridHintPillText: { color: Colors.accent, fontFamily: FontFamily.bodyBold, fontSize: 11 },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 12 },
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
