type Color = 'red' | 'yellow' | 'blue' | 'green';
type GameMode = 'normal' | 'speed';

const COLORS: Color[] = ['red', 'yellow', 'blue', 'green'];

const MODE_CONFIG: Record<GameMode, { lightOn: number; lightOff: number }> = {
  normal: { lightOn: 600, lightOff: 300 },
  speed: { lightOn: 300, lightOff: 150 },
};

interface LeaderboardEntry {
  id: string;
  playerId: string;
  nickname: string;
  level: number;
  mode: GameMode;
  submitTime: string;
}

interface LeaderboardResponse {
  leaderboard: LeaderboardEntry[];
}

interface SubmitResponse {
  entry: LeaderboardEntry;
  playerId: string;
  rank: number | null;
  isNewRecord: boolean;
  isTopTen: boolean;
  leaderboard: LeaderboardEntry[];
}

interface ErrorResponse {
  error: string;
}

class ColorMemoryGame {
  private sequence: Color[] = [];
  private playerIndex: number = 0;
  private isPlaying: boolean = false;
  private isShowingSequence: boolean = false;
  private level: number = 0;
  private highScore: number = 0;
  private currentMode: GameMode = 'normal';
  private playerId: string | null = null;
  private pendingScore: number = 0;
  private isSubmitting: boolean = false;

  private readonly buttons: NodeListOf<HTMLButtonElement>;
  private readonly startBtn: HTMLButtonElement;
  private readonly currentLevelEl: HTMLElement;
  private readonly highScoreEl: HTMLElement;
  private readonly gameStatusEl: HTMLElement;
  private readonly nicknameInput: HTMLInputElement;
  private readonly modeSelect: HTMLSelectElement;
  private readonly leaderboardBtn: HTMLButtonElement;
  private readonly leaderboardPanel: HTMLElement;
  private readonly leaderboardClose: HTMLButtonElement;
  private readonly leaderboardBody: HTMLTableSectionElement;
  private readonly leaderboardEmpty: HTMLElement;
  private readonly nicknameModal: HTMLElement;
  private readonly modalScoreText: HTMLElement;
  private readonly modalNickname: HTMLInputElement;
  private readonly modalSaveBtn: HTMLButtonElement;
  private readonly modalSkipBtn: HTMLButtonElement;
  private readonly modalError: HTMLElement;
  private readonly lbTabs: NodeListOf<HTMLButtonElement>;

  constructor() {
    this.buttons = document.querySelectorAll('.color-btn');
    this.startBtn = document.getElementById('start-btn') as HTMLButtonElement;
    this.currentLevelEl = document.getElementById('current-level') as HTMLElement;
    this.highScoreEl = document.getElementById('high-score') as HTMLElement;
    this.gameStatusEl = document.getElementById('game-status') as HTMLElement;
    this.nicknameInput = document.getElementById('nickname-input') as HTMLInputElement;
    this.modeSelect = document.getElementById('mode-select') as HTMLSelectElement;
    this.leaderboardBtn = document.getElementById('leaderboard-btn') as HTMLButtonElement;
    this.leaderboardPanel = document.getElementById('leaderboard-panel') as HTMLElement;
    this.leaderboardClose = document.getElementById('leaderboard-close') as HTMLButtonElement;
    this.leaderboardBody = document.getElementById('leaderboard-body') as HTMLTableSectionElement;
    this.leaderboardEmpty = document.getElementById('leaderboard-empty') as HTMLElement;
    this.nicknameModal = document.getElementById('nickname-modal') as HTMLElement;
    this.modalScoreText = document.getElementById('modal-score-text') as HTMLElement;
    this.modalNickname = document.getElementById('modal-nickname') as HTMLInputElement;
    this.modalSaveBtn = document.getElementById('modal-save-btn') as HTMLButtonElement;
    this.modalSkipBtn = document.getElementById('modal-skip-btn') as HTMLButtonElement;
    this.modalError = document.getElementById('modal-error') as HTMLElement;
    this.lbTabs = document.querySelectorAll('.lb-tab');

    this.init();
  }

  private async init(): Promise<void> {
    this.setupEventListeners();
    this.restoreNickname();
    this.restorePlayerId();
    await this.fetchHighScore();
  }

  private restoreNickname(): void {
    const saved = localStorage.getItem('game_nickname');
    if (saved) {
      this.nicknameInput.value = saved;
    }
  }

  private saveNickname(nickname: string): void {
    localStorage.setItem('game_nickname', nickname);
  }

  private restorePlayerId(): void {
    const saved = localStorage.getItem('game_player_id');
    if (saved) {
      this.playerId = saved;
    }
  }

  private savePlayerId(playerId: string): void {
    this.playerId = playerId;
    localStorage.setItem('game_player_id', playerId);
  }

  private setupEventListeners(): void {
    this.startBtn.addEventListener('click', () => this.startGame());

    this.buttons.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const color = (e.target as HTMLButtonElement).dataset.color as Color;
        this.handlePlayerInput(color);
      });
    });

    this.modeSelect.addEventListener('change', () => {
      this.currentMode = this.modeSelect.value as GameMode;
    });

    this.leaderboardBtn.addEventListener('click', () => this.toggleLeaderboard());
    this.leaderboardClose.addEventListener('click', () => this.hideLeaderboard());

    this.lbTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        this.lbTabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this.fetchAndRenderLeaderboard(tab.dataset.mode as GameMode);
      });
    });

    this.modalSaveBtn.addEventListener('click', () => this.submitScore());
    this.modalSkipBtn.addEventListener('click', () => this.closeModal());

    this.modalNickname.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        this.submitScore();
      }
    });
  }

  private async fetchHighScore(): Promise<void> {
    try {
      const response = await fetch('/api/highscore');
      const data = await response.json();
      this.highScore = data.highScore;
      this.highScoreEl.textContent = this.highScore.toString();
    } catch (error) {
      console.error('获取最高分失败:', error);
    }
  }

  private toggleLeaderboard(): void {
    if (this.leaderboardPanel.classList.contains('hidden')) {
      this.showLeaderboard();
    } else {
      this.hideLeaderboard();
    }
  }

  private showLeaderboard(): void {
    this.leaderboardPanel.classList.remove('hidden');
    const activeTab = document.querySelector('.lb-tab.active') as HTMLButtonElement;
    const mode = (activeTab?.dataset.mode || this.currentMode) as GameMode;
    this.fetchAndRenderLeaderboard(mode);
  }

  private hideLeaderboard(): void {
    this.leaderboardPanel.classList.add('hidden');
  }

  private switchTab(mode: GameMode): void {
    this.lbTabs.forEach(t => {
      t.classList.toggle('active', t.dataset.mode === mode);
    });
  }

  private async fetchAndRenderLeaderboard(mode: GameMode): Promise<void> {
    try {
      const response = await fetch(`/api/leaderboard?mode=${mode}`);
      const data = await response.json() as LeaderboardResponse;
      this.renderLeaderboard(data.leaderboard);
    } catch (error) {
      console.error('获取排行榜失败:', error);
    }
  }

  private renderLeaderboard(entries: LeaderboardEntry[]): void {
    this.leaderboardBody.innerHTML = '';

    if (entries.length === 0) {
      this.leaderboardEmpty.classList.remove('hidden');
      return;
    }

    this.leaderboardEmpty.classList.add('hidden');

    let myRow: HTMLTableRowElement | null = null;

    entries.forEach((entry, index) => {
      const rank = index + 1;
      const tr = document.createElement('tr');

      const isOwn = this.playerId != null && entry.playerId === this.playerId;
      if (isOwn) {
        tr.classList.add('own-row');
        myRow = tr;
      }

      tr.classList.add(`rank-${rank}`);

      const rankText = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `${rank}`;
      const timeStr = this.formatTime(entry.submitTime);

      const myBadge = isOwn ? '<span class="my-badge">我的</span>' : '';

      tr.innerHTML = `
        <td><span class="rank-medal">${rankText}</span></td>
        <td>${this.escapeHtml(entry.nickname)}${myBadge}</td>
        <td>${entry.level}</td>
        <td>${timeStr}</td>
      `;

      this.leaderboardBody.appendChild(tr);
    });

    if (myRow) {
      requestAnimationFrame(() => {
        myRow?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  }

  private formatTime(isoStr: string): string {
    try {
      const d = new Date(isoStr);
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const hour = String(d.getHours()).padStart(2, '0');
      const min = String(d.getMinutes()).padStart(2, '0');
      return `${month}-${day} ${hour}:${min}`;
    } catch {
      return '';
    }
  }

  private escapeHtml(str: string): string {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  private showNicknameModal(score: number): void {
    this.pendingScore = score;
    this.modalScoreText.textContent = `你完成了 ${score} 关`;
    this.modalNickname.value = this.nicknameInput.value;
    this.hideModalError();
    this.nicknameModal.classList.remove('hidden');
    setTimeout(() => this.modalNickname.focus(), 100);
  }

  private closeModal(): void {
    if (this.isSubmitting) return;
    this.nicknameModal.classList.add('hidden');
  }

  private showModalError(message: string): void {
    this.modalError.textContent = message;
    this.modalError.classList.remove('hidden');
  }

  private hideModalError(): void {
    this.modalError.classList.add('hidden');
  }

  private async submitScore(): Promise<void> {
    if (this.isSubmitting) return;

    const nickname = this.modalNickname.value.trim();
    if (!nickname) {
      this.showModalError('昵称不能为空');
      this.modalNickname.focus();
      return;
    }

    if (nickname.length > 12) {
      this.showModalError('昵称不能超过12个字符');
      this.modalNickname.focus();
      return;
    }

    this.isSubmitting = true;
    this.modalSaveBtn.disabled = true;
    this.hideModalError();

    try {
      const response = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nickname,
          level: this.pendingScore,
          mode: this.currentMode,
          playerId: this.playerId || undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        const errData = data as ErrorResponse;
        this.showModalError(errData.error || '保存成绩失败，请重试');
        return;
      }

      const result = data as SubmitResponse;

      if (result.playerId) {
        this.savePlayerId(result.playerId);
      }

      this.saveNickname(nickname);
      this.nicknameInput.value = nickname;

      if (result.isNewRecord) {
        this.showStatus('🎉 新纪录！', 'success');
      }

      const topScore = result.leaderboard[0]?.level ?? 0;
      if (topScore > this.highScore) {
        this.highScore = topScore;
        this.highScoreEl.textContent = this.highScore.toString();
      }

      this.nicknameModal.classList.add('hidden');

      this.switchTab(this.currentMode);
      this.showLeaderboard();
      this.renderLeaderboard(result.leaderboard);
    } catch (error) {
      console.error('保存成绩失败:', error);
      this.showModalError('网络错误，保存成绩失败，请重试');
    } finally {
      this.isSubmitting = false;
      this.modalSaveBtn.disabled = false;
    }
  }

  private startGame(): void {
    this.currentMode = this.modeSelect.value as GameMode;
    this.sequence = [];
    this.playerIndex = 0;
    this.level = 0;
    this.isPlaying = true;
    this.currentLevelEl.textContent = '0';

    this.setButtonsDisabled(true);
    this.startBtn.disabled = true;

    this.showStatus('游戏开始！', 'playing');
    this.nextRound();
  }

  private get lightOnDuration(): number {
    return MODE_CONFIG[this.currentMode].lightOn;
  }

  private get lightOffDuration(): number {
    return MODE_CONFIG[this.currentMode].lightOff;
  }

  private nextRound(): void {
    this.level++;
    this.currentLevelEl.textContent = this.level.toString();
    this.playerIndex = 0;

    const randomColor = COLORS[Math.floor(Math.random() * COLORS.length)];
    this.sequence.push(randomColor);

    this.showStatus(`第 ${this.level} 关 - 记住序列`, 'playing');
    this.showSequence();
  }

  private async showSequence(): Promise<void> {
    this.isShowingSequence = true;
    this.setButtonsDisabled(true);

    await this.delay(500);

    for (let i = 0; i < this.sequence.length; i++) {
      const color = this.sequence[i];
      await this.lightUpButton(color);

      if (i < this.sequence.length - 1) {
        await this.delay(this.lightOffDuration);
      }
    }

    this.isShowingSequence = false;
    this.setButtonsDisabled(false);
    this.showStatus('请按顺序点击按钮', 'playing');
  }

  private async lightUpButton(color: Color): Promise<void> {
    const button = this.getButtonByColor(color);
    if (!button) return;

    button.classList.add('active');
    await this.delay(this.lightOnDuration);
    button.classList.remove('active');
  }

  private getButtonByColor(color: Color): HTMLButtonElement | null {
    return document.querySelector(`.color-btn[data-color="${color}"]`);
  }

  private async handlePlayerInput(color: Color): Promise<void> {
    if (!this.isPlaying || this.isShowingSequence) return;

    const expectedColor = this.sequence[this.playerIndex];
    const button = this.getButtonByColor(color);

    if (color === expectedColor) {
      button?.classList.add('correct');
      await this.delay(200);
      button?.classList.remove('correct');

      this.playerIndex++;

      if (this.playerIndex === this.sequence.length) {
        this.showStatus('正确！准备下一关...', 'success');
        this.setButtonsDisabled(true);
        await this.delay(1000);
        this.nextRound();
      }
    } else {
      button?.classList.add('wrong');
      await this.delay(500);
      button?.classList.remove('wrong');

      this.gameOver();
    }
  }

  private async gameOver(): Promise<void> {
    this.isPlaying = false;
    this.setButtonsDisabled(true);
    this.startBtn.disabled = false;

    const finalScore = this.level - 1;
    this.showStatus(`游戏结束！你完成了 ${finalScore} 关`, 'gameover');

    this.showNicknameModal(finalScore);
  }

  private setButtonsDisabled(disabled: boolean): void {
    this.buttons.forEach(btn => {
      btn.disabled = disabled;
    });
  }

  private showStatus(message: string, type: 'playing' | 'gameover' | 'success' | '' = ''): void {
    this.gameStatusEl.textContent = message;
    this.gameStatusEl.className = 'game-status';
    if (type) {
      this.gameStatusEl.classList.add(type);
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

new ColorMemoryGame();
