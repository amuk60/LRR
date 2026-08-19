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
    const categories = [...new Set(app.getCandidates().map((r) => r.category))];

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
    // 지금 목데이터로 돌고 있으면 **먼저** 알린다. 이 배너가 없으면 '국밥집 정든'
    // 같은 가상 식당을 실제 가게로 착각한다.
    mockDataBanner(app),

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

    dislikeCard(app),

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
 * "후보: …" 한 줄. 무엇을 후보로 쓰는지 + 태그가 붙었는지.
 *
 * 태그 상태를 같이 보여 주는 이유: 태그가 없으면 숙취 토글이 아무 일도 하지 않는다.
 * 그게 화면에 안 보이면 "숙취를 켰는데 결과가 안 바뀐다"로만 보인다.
 */
function sourceText(app) {
  const base = `후보: ${app.candidateSourceLabel()}`;
  if (!app.isLive()) return base;

  const { done, tagged, reason } = app.getTagState();
  if (!done) return `${base} · 태그 붙이는 중…`;
  if (reason) return `${base} · 태그 실패(${reason}) — 숙취 배수는 안 걸려요`;
  return `${base} · 태그 ${tagged}곳 (해장·기름진)`;
}

/**
 * 목데이터로 돌고 있다는 경고.
 *
 * 실시간 후보일 때는 아무것도 그리지 않는다 — 정상 상태에 배너를 띄우면 곧 무시하게 된다.
 * 실패 이유를 같이 적는 게 핵심이다. 조용히 목데이터로 되돌아가면 "왜 없는 가게가
 * 나오지?" 를 사람이 알아낼 방법이 없다.
 */
function mockDataBanner(app) {
  if (app.isLive()) return null;

  const tagState = app.getTagState();
  const why = tagState.reason ? ` (${tagState.reason})` : '';

  return app.el('p', {
    class: 'notice',
    text: `⚠️ 지금은 목데이터(실제로 없는 가상 식당 48곳)로 추천 중이에요${why}. `
      + '실제 가게로 바꾸려면 아래 [내 위치 쓰기] 를 눌러 위치를 허용해 주세요.',
  });
}

/**
 * 편식 — 이건 아예 안 먹는다 (AC-01 · AC-16).
 *
 * 여기 담긴 세부분류는 `travel/filters.js` 의 **하드필터 1번**이 후보에서 통째로
 * 없앤다. 세션 거부([이건 싫어])와 **다른 층**이다:
 *   · 세션 거부 — 이번 한 번만. 후보 0곳이 되면 완화 단계에서 풀린다.
 *   · 편식      — 프로필에 저장되고, **어떤 완화로도 풀리지 않는다.**
 *
 * 그래서 입력도 여기(프로필)에 따로 둔다. 지금까지는 이 값을 넣는 길이
 * 「막다른 조건 만들기」 시연 버튼의 하드코딩(`['양고기']`)뿐이었다.
 */
function dislikeCard(app) {
  const { state } = app;
  const disliked = state.profile.dislikedSubCategories ?? [];

  /** 프로필에 저장하고 화면을 다시 그린다. 하드필터가 다음 추천에서 바로 읽는다. */
  function save(next) {
    app.updateProfile({
      ...state.profile,
      // 중복·빈 문자열을 걸러서 넣는다. 같은 값이 두 번 들어가도 필터는 돌지만
      // 화면에 칩이 두 개 뜨고 지울 때 하나만 사라진다.
      dislikedSubCategories: [...new Set(next.map((s) => s.trim()).filter(Boolean))],
    });
    state.changeNote = '';
    app.go('S1', { transition: 'none' });
  }

  const add = (value) => { if (value) save([...disliked, value]); };
  const remove = (value) => save(disliked.filter((v) => v !== value));

  // 지금 후보에 실제로 있는 세부분류만 고르게 한다. 없는 걸 고르면 아무 효과가 없어서
  // "설정했는데 안 걸러진다"로 보인다.
  const available = [...new Set(app.getCandidates().map((r) => r.sub_category))]
    .filter((sub) => !disliked.includes(sub))
    .sort((a, b) => a.localeCompare(b, 'ko'));

  const picker = app.el('select', {
    class: 'picker',
    onChange: (event) => { add(event.target.value); },
  },
    app.el('option', { value: '', text: `안 먹는 걸 골라 주세요 (${available.length}종)` }),
    available.map((sub) => app.el('option', { value: sub, text: sub })),
  );

  const chips = disliked.length === 0
    ? [app.el('span', { class: 'switch__sub', text: '아직 없어요 — 다 먹어요!' })]
    : disliked.map((sub) => app.el('button', {
      class: 'segment__btn',
      type: 'button',
      text: `${sub} ✕`,
      'aria-label': `${sub} 편식 해제`,
      onClick: () => remove(sub),
    }));

  return app.el('div', { class: 'card' },
    app.el('div', { class: 'field' },
      app.el('span', { class: 'field__label', text: '이건 아예 안 먹어요 (편식)' }),
      app.el('div', { class: 'segment' }, chips),
      picker,
      app.el('p', {
        class: 'dummy-flag',
        text: '편식은 프로필에 저장되고, 후보가 0곳이 되어도 절대 풀리지 않아요. '
          + '한 번만 빼고 싶으면 추천 화면의 [이건 싫어] 를 쓰세요.',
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

  // 지금 추천이 무엇을 후보로 쓰는지. 목데이터인지 실제 가게인지 화면에서 구별돼야
  // "왜 이런 식당 이름이 나오지?" 를 사람이 스스로 알 수 있다.
  const source = app.el('span', { class: 'dummy-flag', text: sourceText(app) });

  const picker = app.el('select', {
    class: 'picker',
    onChange: (event) => {
      app.setLocationTo(event.target.value);
      current.textContent = state.locationLabel;
      source.textContent = sourceText(app);
    },
  },
    app.el('option', { value: '', text: '식당 밀집 지역 중심 (기본)' }),
    app.getCandidates().map((place) => app.el('option', {
      value: place.id,
      text: `${place.name} 근처`,
    })),
  );

  /**
   * GPS → 그 주변 실제 가게로 후보 갈아끼우기.
   *
   * 두 단계가 따로 실패할 수 있어서 문구도 따로 만든다. 어느 쪽이 실패해도
   * 화면은 그대로 살아 있고 남은 것으로 계속 추천한다(AC-23).
   */
  async function useGps() {
    current.textContent = '위치 확인 중…';
    // 검색 4초 + 태깅 9초쯤 걸린다. 무슨 일이 진행 중인지 안 알려 주면 멈춘 줄 안다.
    source.textContent = '후보: 주변 가게를 찾고 태그를 붙이는 중…';

    const result = await app.useMyLocation();

    if (!result.ok) {
      current.textContent = `${result.reason} — ${state.locationLabel} 으로 계속할게요`;
      source.textContent = sourceText(app);
      return;
    }

    if (result.live?.ok) {
      // 후보가 실제 가게로 바뀌었으니 기준점 목록도 그 가게들로 다시 그린다.
      // 다시 그려도 문구는 state.locationLabel·candidateSourceLabel() 에서 복원된다.
      app.go('S1', { transition: 'none' });
      return;
    }

    // 위치는 받았지만 카카오가 안 됐다. 이유를 남겨야 하므로 다시 그리지 않는다 —
    // 후보가 목데이터 그대로라 기준점 목록도 바뀔 게 없다.
    current.textContent = `내 위치 · ${result.live?.reason ?? '주변 검색 실패'} — 목데이터로 계속할게요`;
    source.textContent = sourceText(app);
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
      source,
    ),
  );
}
