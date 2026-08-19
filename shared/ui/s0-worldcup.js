// shared/ui/s0-worldcup.js — S0 이상형 월드컵 (8강 3라운드, 건너뛰기 가능)
//
// 콜드스타트 3중 대응 ①. 여기서 고른 카테고리를 F12 에서 taste/learning.js 의
// seedFromWorldcup() 에 넘겨 초기 가중치를 심는다. 지금은 승자만 기록한다.

const BRACKET = ['한식', '중식', '일식', '양식', '분식', '아시안', '치킨·버거', '카페·디저트'];
const ROUND_NAME = { 8: '8강', 4: '4강', 2: '결승' };

// 진행 상태는 이 모듈 안에만 둔다. S0 을 벗어나면 reset() 으로 되돌린다.
let queue = [];
let nextRound = [];
let runnerUp = null;   // 결승에서 진 쪽. 우승자 다음으로 선호도가 높다.

/** 대진을 처음 상태로 돌린다. [전체 초기화](F13) 에서도 부른다. */
export function reset() {
  queue = [...BRACKET];
  nextRound = [];
  runnerUp = null;
}

reset();

export function render(app) {
  const [left, right] = queue;
  const roundLabel = ROUND_NAME[queue.length + nextRound.length * 2] ?? '진행 중';

  function choose(winner) {
    // 결승(남은 카드 2장 + 올라간 사람 없음)이면 진 쪽이 준우승이다.
    if (queue.length === 2 && nextRound.length === 0) {
      runnerUp = queue.find((category) => category !== winner) ?? null;
    }

    nextRound.push(winner);
    queue = queue.slice(2);

    if (queue.length === 0) {
      if (nextRound.length === 1) return finish(nextRound[0]);
      queue = nextRound;
      nextRound = [];
    }
    // 같은 화면에서 대진만 바뀐다 — 화면을 밀지 않고 카드만 다시 모이게 한다.
    app.go('S0', { transition: 'refresh' });
  }

  function finish(winner) {
    // seedFromWorldcup 은 새 profile 을 돌려준다. 받아서 덮어써야 시드가 남는다.
    const podium = runnerUp ? [winner, runnerUp] : [winner];
    app.updateProfile(app.seedFromWorldcup(app.state.profile, podium));

    app.state.worldcupDone = true;
    app.state.worldcupWinner = winner;
    app.state.changeNote = `${podium.join(' · ')} 취향을 심어 뒀어요.`;
    reset();
    app.go('S1');
  }

  function skip() {
    // 건너뛰면 프로필을 안 건드린다. 거부 이유가 보조 시드로 대신 작동한다(콜드스타트 ②).
    app.state.worldcupDone = false;
    app.state.worldcupWinner = null;
    app.state.changeNote = '';
    reset();
    app.go('S1');
  }

  const card = (category) => app.el('button', {
    class: 'worldcup__card', type: 'button', 'aria-label': category,
    onClick: () => choose(category),
  },
    app.thumb(category, 'lg'),
    app.el('span', { text: category }),
  );

  return app.el('section', { class: 'screen' },
    app.odi('explore',
      app.el('h2', { class: 'screen__title', text: '어느 쪽이 더 당겨요?' }),
      app.el('p', { class: 'screen__hint', text: '처음 한 번만! 오디가 취향을 익힐게요.' }),
    ),

    app.el('p', { class: 'worldcup__round', text: `${roundLabel} · 남은 대결 ${Math.ceil(queue.length / 2)}판` }),

    app.el('div', { class: 'worldcup' },
      card(left),
      app.el('span', { class: 'worldcup__vs', text: 'VS' }),
      card(right),
    ),

    app.el('div', { class: 'cta' },
      app.el('button', {
        class: 'btn btn--ghost', type: 'button', text: '나중에 할래요',
        onClick: skip,
      }),
    ),
  );
}
