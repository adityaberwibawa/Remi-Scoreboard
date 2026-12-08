import { memo, useCallback, useMemo, useRef } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  ScrollViewInstance,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useRenderCount } from '../perf/renderStats';
import { Colors, FontFamily, MAX_CONTENT_WIDTH, Radius, Soft } from '../theme';
import type { GameSession, Participant, Player } from '../types';
import { PlayerAvatar } from './PlayerAvatar';

const ROW_H = 48;
const HEAD_H = 80;
const MAX_VISIBLE_ROWS = 7;
const LABEL_W = 48;
const TABLE_MARGIN = 24;
const MIN_COL_W = 84;
const MAX_COL_W = 140;

interface Props {
  session: GameSession;
  players: Player[];
  activeParts: Participant[];
  sessionTotals: Record<string, number>;
  rankOf: Record<string, number>;
  ongoing: boolean;
  onEditCell: (roundNumber: number, playerId: string) => void;
}

interface GameCellProps {
  roundNumber: number;
  playerId: string;
  name: string;
  value: number;
  isBest: boolean;
  ongoing: boolean;
  colWidth: number;
  onEditCell: (roundNumber: number, playerId: string) => void;
}

const GameCell = memo(function GameCell({
  roundNumber,
  playerId,
  name,
  value,
  isBest,
  ongoing,
  colWidth,
  onEditCell,
}: GameCellProps) {
  useRenderCount('GameCell');
  const negative = value < 0;
  const isZero = value === 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ronde ${roundNumber}, ${name}, skor ${value}${
        negative ? ', kena pentung' : ''
      }${!negative && isBest ? ', tertinggi ronde ini' : ''}${ongoing ? '. Ketuk untuk ubah.' : ''}`}
      disabled={!ongoing}
      onPress={() => onEditCell(roundNumber, playerId)}
      style={({ pressed }) => [
        styles.cell,
        { width: colWidth },
        pressed && ongoing && styles.cellPressed,
        !ongoing && styles.cellDisabled,
      ]}>
      <View
        style={[
          styles.pill,
          !negative && isBest && styles.pillBest,
          negative && styles.pillMinus,
        ]}>
        <Text
          style={[
            styles.cellText,
            !negative && isBest && styles.cellBest,
            negative && styles.cellMinus,
            isZero && !isBest && styles.cellZero,
          ]}>
          {value > 0 ? `+${value}` : `${value}`}
        </Text>
      </View>
    </Pressable>
  );
});

/** Tabel skor terisolasi: perubahan state modal/toast di layar induk tidak merender ulang grid. */
export const GameTable = memo(function GameTable({
  session,
  players,
  activeParts,
  sessionTotals,
  rankOf,
  ongoing,
  onEditCell,
}: Props) {
  useRenderCount('GameTable');
  const { width: windowWidth } = useWindowDimensions();
  const labelScroll = useRef<ScrollViewInstance>(null);

  const playerById = useMemo(() => {
    const map = new Map<string, Player>();
    for (const player of players) map.set(player.id, player);
    return map;
  }, [players]);

  const lastRound = useMemo(
    () => session.rounds.reduce((max, round) => Math.max(max, round.roundNumber), 0),
    [session.rounds],
  );

  const bestByRound = useMemo(() => {
    const map = new Map<number, number>();
    for (const round of session.rounds) {
      let best = -Infinity;
      for (const part of activeParts) {
        const value = round.scores[part.playerId] ?? 0;
        if (value > best) best = value;
      }
      map.set(round.roundNumber, Number.isFinite(best) ? best : 0);
    }
    return map;
  }, [session.rounds, activeParts]);

  const contentWidth = Math.min(windowWidth, MAX_CONTENT_WIDTH);
  const available = Math.max(0, contentWidth - LABEL_W - TABLE_MARGIN);
  const isWide = windowWidth >= 720;
  const minCol = isWide ? 104 : MIN_COL_W;
  const maxCol = isWide ? 180 : MAX_COL_W;
  const evenCol = available / Math.max(1, activeParts.length);
  const colWidth = Math.floor(Math.min(maxCol, Math.max(minCol, evenCol)));
  const totalGridWidth = activeParts.length * colWidth;
  const visibleRows = Math.min(Math.max(session.rounds.length, 1), MAX_VISIBLE_ROWS);
  const bodyMaxHeight = visibleRows * ROW_H;
  const gridH = session.rounds.length === 0 ? 150 : bodyMaxHeight;
  const tableMaxHeight = HEAD_H + gridH + 2;

  const syncLabels = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    labelScroll.current?.scrollTo({ y: event.nativeEvent.contentOffset.y, animated: false });
  }, []);

  return (
    <View style={[styles.table, { maxHeight: tableMaxHeight }]}>
      <View style={styles.mainRow}>
        <View style={styles.leftCol}>
          <View style={styles.corner}>
            <Text style={styles.cornerTop}>Rnd</Text>
            <Text style={styles.cornerText}>№</Text>
          </View>
          <ScrollView
            ref={labelScroll}
            scrollEnabled={false}
            showsVerticalScrollIndicator={false}
            style={{ width: LABEL_W, maxHeight: gridH }}>
            {session.rounds.map((round) => {
              const isLatest = round.roundNumber === lastRound;
              return (
                <View key={round.roundNumber} style={styles.labelCell}>
                  {isLatest ? <View style={styles.labelDot} /> : null}
                  <Text style={[styles.labelText, isLatest && styles.labelTextLatest]}>
                    R{round.roundNumber}
                  </Text>
                </View>
              );
            })}
          </ScrollView>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rightPane}>
          <View style={{ width: totalGridWidth }}>
            <View style={styles.headCols}>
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
                    style={[styles.headCell, { width: colWidth }]}>
                    <View style={styles.headAvatarWrap}>
                      <PlayerAvatar name={player.name} avatar={player.avatar} size={24} />
                      <View
                        accessibilityElementsHidden
                        importantForAccessibility="no-hide-descendants"
                        style={[
                          styles.headRank,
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
                    <Text style={styles.headName} numberOfLines={1} ellipsizeMode="tail">
                      {player.name}
                    </Text>
                    <View style={[styles.headPill, isLead && styles.headPillFirst]}>
                      <Text style={[styles.headTotal, isLead && styles.headTotalFirst]}>
                        {total}
                      </Text>
                      <Text style={[styles.headPts, isLead && styles.headPtsFirst]}>pts</Text>
                    </View>
                  </View>
                );
              })}
            </View>
            <ScrollView
              onScroll={syncLabels}
              scrollEventThrottle={16}
              showsVerticalScrollIndicator={false}
              style={{ width: totalGridWidth, maxHeight: gridH }}>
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
                session.rounds.map((round) => {
                  const best = bestByRound.get(round.roundNumber) ?? 0;
                  const isLatest = round.roundNumber === lastRound;
                  return (
                    <View
                      key={round.roundNumber}
                      style={[
                        styles.gridRow,
                        round.roundNumber % 2 === 0 && styles.gridRowZebra,
                        isLatest && styles.gridRowLatest,
                      ]}>
                      {activeParts.map((part) => {
                        const player = playerById.get(part.playerId);
                        if (!player) return null;
                        const value = round.scores[part.playerId] ?? 0;
                        return (
                          <GameCell
                            key={part.playerId}
                            roundNumber={round.roundNumber}
                            playerId={part.playerId}
                            name={player.name}
                            value={value}
                            isBest={value === best && activeParts.length > 1}
                            ongoing={ongoing}
                            colWidth={colWidth}
                            onEditCell={onEditCell}
                          />
                        );
                      })}
                    </View>
                  );
                })
              )}
            </ScrollView>
          </View>
        </ScrollView>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  table: {
    marginHorizontal: 12,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    overflow: 'hidden',
    flexGrow: 0,
    flexShrink: 1,
    minHeight: 180,
  },
  mainRow: { flexDirection: 'row' },
  leftCol: { width: LABEL_W },
  rightPane: { flex: 1 },
  corner: {
    width: LABEL_W,
    minHeight: HEAD_H,
    backgroundColor: Colors.base,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  cornerText: { color: Colors.ink, fontFamily: FontFamily.display, fontSize: 12 },
  cornerTop: { color: Colors.muted, fontFamily: FontFamily.bodyBold, fontSize: 9 },
  headCols: {
    flexDirection: 'row',
    backgroundColor: Colors.base,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headCell: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 4,
    borderLeftWidth: 1,
    borderLeftColor: Colors.border,
    gap: 4,
    minHeight: HEAD_H,
  },
  headAvatarWrap: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  headRank: {
    position: 'absolute',
    top: -5,
    right: -12,
    borderRadius: Radius.full,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  headRankFirst: { backgroundColor: Colors.gold },
  headRankRest: { backgroundColor: Colors.rank },
  headRankText: { fontFamily: FontFamily.bodyBold, fontSize: 8 },
  headRankTextFirst: { color: Colors.coal },
  headRankTextRest: { color: Colors.ink },
  headName: {
    color: Colors.ink,
    fontFamily: FontFamily.bodySemi,
    fontSize: 12,
    flexShrink: 1,
    maxWidth: '100%',
  },
  headPill: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 2,
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  headPillFirst: { backgroundColor: Soft.goldSoft, borderColor: Colors.gold },
  headTotal: { color: Colors.ink, fontFamily: FontFamily.display, fontSize: 13 },
  headTotalFirst: { color: Colors.gold },
  headPts: { color: Colors.muted, fontFamily: FontFamily.body, fontSize: 8 },
  headPtsFirst: { color: Colors.gold },
  labelCell: {
    width: LABEL_W,
    height: ROW_H,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    backgroundColor: Colors.card,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  labelText: { color: Colors.muted, fontFamily: FontFamily.bodyBold, fontSize: 12 },
  labelTextLatest: { color: Colors.gold },
  labelDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.gold },
  gridRow: { flexDirection: 'row' },
  gridRowZebra: { backgroundColor: 'rgba(255, 255, 255, 0.025)' },
  gridRowLatest: { backgroundColor: Soft.goldSoft },
  cell: {
    height: ROW_H,
    alignItems: 'stretch',
    justifyContent: 'center',
    borderLeftWidth: 1,
    borderLeftColor: Colors.border,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  pill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.raised,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: Radius.sm,
    paddingHorizontal: 2,
  },
  pillBest: { backgroundColor: Soft.goldSoft, borderColor: Colors.gold },
  pillMinus: { backgroundColor: Soft.dangerSoft, borderColor: Colors.danger },
  cellPressed: { opacity: 0.6 },
  cellDisabled: { opacity: 0.85 },
  cellText: { color: Colors.ink, fontFamily: FontFamily.display, fontSize: 13 },
  cellBest: { color: Colors.gold },
  cellMinus: { color: Colors.danger },
  cellZero: { color: Colors.muted },
  emptyGrid: {
    flex: 1,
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
});
