// shared/ui/s1-input.js — S1 상태 입력
//
// 모드 3버튼 · 숙취 토글 · 이동수단 3버튼 · 최대 이동시간 슬라이더 · (접힘) 고급 필터.
// [오디야, 골라줘!] 는 shared/pipeline.js 의 recommend() 를 부른다 (F8 완료).

const MODES = [
  { value: 'hungry', label: '겁나배고픔' },
  { value: 'gourmet', label: '미식' },
  { value: 'challenge', label: '도전' },
];

const TRANSPORTS = [
  { value: 'walk', label: '도보' },
  { value: 'bike', label: '자전거' },
  { value: 'car', label: '자차' },
];

/**
 * 셋 중 하나 고르는 버튼 줄.
 *
 * 고를 때 화면을 다시 그리지 않고 aria-pressed 만 바꾼다. 다시 그리면 DOM 이 새로 생겨서
 * 색 전환이 끊기고(새 노드는 처음부터 최종 색이다) 안 누른 다른 줄까지 애니메이션이 다시 돈다.
 */
function segment(app, options, current, onPick) {
  const buttons = options.map((option) => app.el('button', {
    class: 'segment__btn',
    type: 'button',
    text: option.label,
    'aria-pressed': option.value === current ? 'true' : 'false',
    onClick: () => {
      onPick(option.value);
      buttons.forEach((button, index) => {
        button.setAttribute('aria-pressed', options[index].value === option.value ? 'true' : 'false');
      });
    },
  }));

  return app.el('div', { class: 'segment' }, buttons);
}

export function render(app) {
  const { state } = app;

  const minutesValue = app.el('span', {
    class: 'slider-row__value', text: `${state.maxMinutes}분`,
  });

  const slider = app.el('input', {
    class: 'slider', type: 'range', min: '5', max: '40', step: '5',
    value: String(state.maxMinutes),
    onInput: (event) => {
      state.maxMinutes = Number(event.target.value);
      minutesValue.textContent = `${state.maxMinutes}분`;
    },
  });

  /** 페르소나 강제 주입 — 9장 발표 직전 루틴. 프로필을 통째로 갈아끼운다. */
  function loadPersona(count) {
    app.injectPersona(count);
    app.reloadProfile();
    clearSession();
    state.changeNote = `페르소나 ${count}회를 주입했어요 — 방문 이력 ${state.profile.visitHistory.length}건.`;
    app.go('S1', { transition: 'refresh' });
  }

  /**
   * 후보 0곳 상황을 일부러 만든다 (SPEC 7장 시연용).
   *
   * 거리로는 안 만들어진다 — 목데이터 48곳이 밀집해 있어 도보 5분에도 6곳은 남는다.
   * 그래서 **모든 카테고리를 이번 세션에서 거부**하고 편식 하나를 걸어 둔다. 그러면:
   *   하드필터 0곳 → 완화 ①이동시간 +10분 (여전히 0곳) → ③세션 거부 해제 (복구)
   * 이때 **편식만은 끝까지 안 풀린다** — 그게 AC-16 이고, 무대에서 보여 줄 대목이다.
   */
  function deadEnd() {
    const categories = [...new Set(app.getAllRestaurants().map((r) => r.category))];

    state.session.rejectedCategories = categories;
    state.session.rejectedSubCategories = [];
    state.session.maxMinutesOverride = null;
    // [골라줘] 가 세션 거부를 비우게 두면 방금 만든 막다른 조건이 그대로 사라진다.
    // 이번 한 번만 유지하고, 그다음부터는 평소대로 비운다.
    state.session.keepRejections = true;
    app.updateProfile({ ...state.profile, dislikedSubCategories: ['양고기'] });

    state.rankChange = null;
    state.changeNote = `카테고리 ${categories.length}종을 이번 세션에서 전부 거부하고, 편식에 '양고기'를 걸었어요. `
      + '[오디야, 골라줘!] 를 누르면 오디가 조건을 어떻게 푸는지 보입니다.';
    app.go('S1', { transition: 'refresh' });
  }

  /** 전체 초기화 — 학습·이력·월드컵까지 전부 0으로 (AC-25). */
  function resetEverything() {
    app.resetAll();
    app.reloadProfile();
    clearSession();
    state.worldcupDone = false;
    state.worldcupWinner = null;
    state.picked = null;
    state.alternatives = [];
    state.rankChange = null;
    state.changeNote = '전부 초기화했어요. 학습도 방문 이력도 0이에요.';
    app.go('S1', { transition: 'refresh' });
  }

  /** 이번 세션에만 살던 것들을 비운다. 프로필과 다른 층이라 따로 지운다. */
  function clearSession() {
    state.session.rejectedCategories = [];
    state.session.rejectedSubCategories = [];
    state.session.closedTodayIds = [];
    state.session.maxMinutesOverride = null;
    state.session.keepRejections = false;
  }

  function recommend() {
    // 새로 고르는 참이니 이번 세션의 거부·완화 기록을 비운다.
    // 단 [닫혀있어요] 로 뺀 곳은 남긴다 — 세션 내내 안 나와야 한다(AC-21).
    // 「막다른 조건 만들기」 직후 한 번은 비우지 않는다 — 안 그러면 시연이 성립하지 않는다.
    if (state.session.keepRejections) {
      state.session.keepRejections = false;
    } else {
      state.session.rejectedCategories = [];
      state.session.rejectedSubCategories = [];
      state.session.maxMinutesOverride = null;
    }
    state.changeNote = '';
    state.rankChange = null;

    app.runRecommend();
    app.go('S2');
  }

  return app.el('section', { class: 'screen' },
    // 월드컵 시드·방문 피드백 결과가 여기로 돌아온다. [골라줘] 를 누르면 지워진다.
    state.changeNote && app.el('p', { class: 'notice', text: state.changeNote }),

    app.odi('ask',
      app.el('h2', { class: 'screen__title', text: '오늘 뭐 먹지?' }),
      state.worldcupDone
        ? app.el('p', { class: 'screen__hint', text: `취향 파악 완료 — ${state.worldcupWinner} 좋아하시는군요!` })
        : app.el('p', { class: 'screen__hint', text: '아직 취향을 몰라요. 골라주시면 오디가 배울게요.' }),
    ),

    app.el('div', { class: 'card' },
      app.el('div', { class: 'field' },
        app.el('span', { class: 'field__label', text: '모드' }),
        segment(app, MODES, state.mode, (value) => { state.mode = value; }),
      ),
    ),

    app.el('div', { class: 'card' },
      app.el('label', { class: 'switch' },
        app.el('input', {
          class: 'switch__input',
          type: 'checkbox',
          checked: state.hangover,
          onChange: (event) => { state.hangover = event.target.checked; },
        }),
        app.el('span', { class: 'switch__text' },
          app.el('span', { text: '숙취 있음' }),
          app.el('span', { class: 'switch__sub', text: '해장 ×1.5 · 기름진 ×0.6' }),
        ),
        app.el('span', { class: 'switch__track' }, app.el('span', { class: 'switch__thumb' })),
      ),
    ),

    locationCard(app),

    app.el('div', { class: 'card' },
      app.el('div', { class: 'field' },
        app.el('span', { class: 'field__label', text: '이동수단' }),
        segment(app, TRANSPORTS, state.transport, (value) => { state.transport = value; }),
      ),
    ),

    app.el('div', { class: 'card' },
      app.el('div', { class: 'field' },
        app.el('div', { class: 'slider-row' },
          app.el('span', { class: 'field__label', text: '최대 이동시간' }),
          minutesValue,
        ),
        slider,
        app.el('div', { class: 'slider-scale' },
          app.el('span', { text: '5분' }),
          app.el('span', { text: '40분' }),
        ),
      ),
    ),

    app.el('details', { class: 'card advanced' },
      app.el('summary', { text: '고급 필터' }),
      app.el('div', { class: 'advanced__body' },
        app.el('div', { class: 'field' },
          app.el('span', { class: 'field__label', text: '발표 시연용' }),
          app.el('div', { class: 'segment' },
            app.el('button', {
              class: 'segment__btn', type: 'button', text: '페르소나 5회',
              onClick: () => loadPersona(5),
            }),
            app.el('button', {
              class: 'segment__btn', type: 'button', text: '페르소나 20회',
              onClick: () => loadPersona(20),
            }),
          ),
          app.el('button', {
            class: 'btn', type: 'button', text: '막다른 조건 만들기',
            onClick: deadEnd,
          }),
          app.el('p', {
            class: 'dummy-flag',
            text: `저장된 방문 이력 ${state.profile.visitHistory.length}건 · 학습된 가게 ${Object.keys(state.profile.storeWeights).length}곳`,
          }),
        ),

        app.el('button', {
          class: 'btn', type: 'button', text: '전체 초기화',
          onClick: resetEverything,
        }),
      ),
    ),

    app.el('div', { class: 'cta' },
      app.el('button', {
        class: 'btn btn--primary', type: 'button', text: '오디야, 골라줘!',
        onClick: recommend,
      }),
    ),
  );
}

/**
 * 어디서 출발하나 (F14 · AC-23).
 *
 * 위치 권한이 거부돼도 **크래시 없이** 기본 위치로 계속 간다.
 * 수동 선택은 없는 좌표를 지어내지 않으려고 실제 식당 48곳을 기준점으로 쓴다.
 */
function locationCard(app) {
  const { state } = app;

  const current = app.el('span', { class: 'switch__sub', text: state.locationLabel });

  const picker = app.el('select', {
    class: 'picker',
    onChange: (event) => {
      app.setLocationTo(event.target.value);
      current.textContent = state.locationLabel;
    },
  },
    app.el('option', { value: '', text: '식당 밀집 지역 중심 (기본)' }),
    app.getAllRestaurants().map((place) => app.el('option', {
      value: place.id,
      text: `${place.name} 근처`,
    })),
  );

  async function useGps() {
    current.textContent = '위치 확인 중…';
    const result = await app.useMyLocation();
    // 실패해도 화면은 그대로 산다. 기본 위치로 계속 추천할 수 있다.
    current.textContent = result.ok
      ? state.locationLabel
      : `${result.reason} — ${state.locationLabel} 으로 계속할게요`;
  }

  return app.el('div', { class: 'card' },
    app.el('div', { class: 'field' },
      app.el('span', { class: 'field__label', text: '어디서 출발해요?' }),
      current,
      app.el('div', { class: 'segment' },
        app.el('button', {
          class: 'segment__btn', type: 'button', text: '내 위치 쓰기',
          onClick: useGps,
        }),
      ),
      picker,
    ),
  );
}
