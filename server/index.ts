import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';

type GameMode = 'normal' | 'speed';

interface LeaderboardEntry {
  id: string;
  playerId: string;
  nickname: string;
  level: number;
  mode: GameMode;
  submitTime: string;
}

interface ScoreData {
  leaderboard: LeaderboardEntry[];
}

const app = express();
const PORT = 42007;
const DATA_FILE = path.join(process.cwd(), 'server', 'data', 'scores.json');
const MAX_ENTRIES = 10;

app.use(cors());
app.use(express.json());

const readScoreData = (): ScoreData => {
  const raw = fs.readFileSync(DATA_FILE, 'utf-8');
  return JSON.parse(raw);
};

const writeScoreData = (data: ScoreData): void => {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf-8');
};

const generateId = (): string => {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
};

const generatePlayerId = (): string => {
  return 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
};

const trimLeaderboard = (entries: LeaderboardEntry[]): LeaderboardEntry[] => {
  const uniqueModes = [...new Set(entries.map(e => e.mode))];
  const result: LeaderboardEntry[] = [];
  for (const mode of uniqueModes) {
    const modeEntries = entries
      .filter(e => e.mode === mode)
      .sort((a, b) => b.level - a.level)
      .slice(0, MAX_ENTRIES);
    result.push(...modeEntries);
  }
  return result;
};

app.get('/api/leaderboard', (req, res) => {
  try {
    const data = readScoreData();
    const mode = req.query.mode as GameMode | undefined;

    let entries = data.leaderboard;
    if (mode) {
      entries = entries.filter(e => e.mode === mode);
    }

    entries.sort((a, b) => b.level - a.level);
    entries = entries.slice(0, MAX_ENTRIES);

    res.json({ leaderboard: entries });
  } catch (error) {
    res.status(500).json({ error: '读取排行榜失败' });
  }
});

app.post('/api/leaderboard', (req, res) => {
  try {
    const { nickname, level, mode, playerId } = req.body as {
      nickname?: string;
      level?: number;
      mode?: GameMode;
      playerId?: string;
    };

    if (!nickname || typeof nickname !== 'string' || nickname.trim().length === 0) {
      return res.status(400).json({ error: '昵称不能为空' });
    }
    if (nickname.trim().length > 12) {
      return res.status(400).json({ error: '昵称不能超过12个字符' });
    }
    if (typeof level !== 'number' || level < 0) {
      return res.status(400).json({ error: '无效的关卡数' });
    }
    if (!mode || (mode !== 'normal' && mode !== 'speed')) {
      return res.status(400).json({ error: '无效的游戏模式' });
    }

    const data = readScoreData();
    const finalPlayerId = playerId && typeof playerId === 'string' ? playerId : generatePlayerId();

    const existingIndex = data.leaderboard.findIndex(
      e => e.playerId === finalPlayerId && e.mode === mode
    );

    let newEntry: LeaderboardEntry;

    if (existingIndex >= 0) {
      const existing = data.leaderboard[existingIndex];
      if (level > existing.level) {
        newEntry = {
          ...existing,
          nickname: nickname.trim(),
          level,
          submitTime: new Date().toISOString(),
        };
        data.leaderboard[existingIndex] = newEntry;
      } else {
        newEntry = {
          ...existing,
          nickname: nickname.trim(),
        };
        data.leaderboard[existingIndex] = newEntry;
      }
    } else {
      newEntry = {
        id: generateId(),
        playerId: finalPlayerId,
        nickname: nickname.trim(),
        level,
        mode,
        submitTime: new Date().toISOString(),
      };
      data.leaderboard.push(newEntry);
    }

    data.leaderboard = trimLeaderboard(data.leaderboard);
    writeScoreData(data);

    const currentModeEntries = data.leaderboard
      .filter(e => e.mode === mode)
      .sort((a, b) => b.level - a.level);

    const rank = currentModeEntries.findIndex(e => e.playerId === finalPlayerId) + 1;
    const isNewRecord = rank === 1;

    res.json({
      entry: newEntry,
      playerId: finalPlayerId,
      rank: rank > 0 ? rank : null,
      isNewRecord,
      isTopTen: rank > 0 && rank <= MAX_ENTRIES,
      leaderboard: currentModeEntries.slice(0, MAX_ENTRIES),
    });
  } catch (error) {
    res.status(500).json({ error: '保存成绩失败' });
  }
});

app.get('/api/highscore', (_req, res) => {
  try {
    const data = readScoreData();
    const allSorted = [...data.leaderboard].sort((a, b) => b.level - a.level);
    const highScore = allSorted.length > 0 ? allSorted[0].level : 0;
    res.json({ highScore });
  } catch (error) {
    res.status(500).json({ error: '读取分数失败' });
  }
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});
