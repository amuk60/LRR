// shared/ui/s2-result.js — S2 결과
//
// 추천 1곳 + 점수 분해 리스트 + 대안 2곳 + [여기 갈래][이건 싫어][닫혀있어요].
//
// 점수 분해는 score.js 가 준 breakdown 을 **그대로** 보여 준다. 여기서 가공하지 않는다.
// 표시된 기여값의 합 = 총점 이어야 한다(AC-05) — 화면에서도 합계를 같이 찍어 눈으로 확인한다.
//
// 배달앱이라면 여기 별점이 붙지만 우리는 안 붙인다. SPEC 1장에서 카카오 API 가 평점을 안 줘서
// 평점을 의도적으로 뺐다. 그 자리는 우리 엔진이 매긴 추천점수 배지가 대신한다.

const PRICE_MARK = { 1: '₩', 2: '₩₩', 3: '₩₩₩', 4: '₩₩₩₩' };
const TRANSPORT_FACE = { walk: '🚶', bike: '🚲', car: '🚗' };

function signed(value) {
  return value >= 0 ? `+${value}` : `−${Math.abs(value)}`;
}

/**
 * 이동시간은 추정식이라 소수로 온다(예: 4.3259...).
 *
 * travel/distance.js 를 고쳐서 반올림하면 안 된다 — score.js 의 Time 항이 그 정밀도를 쓴다.
 * 반올림은 **보여 줄 때만** 한다. 0분은 어색하니 최소 1분으로 올린다.
 */
function minutes(value) {
  return Math.max(1, Math.round(value));
}

/** 결제 상세처럼 생긴 점수 분해 목록. 마지막 줄은 합계다. */
function breakdownList(app, breakdown) {
  const sum = breakdown.reduce((acc, line) => acc + line.value, 0);

  return app.el('ul', { class: 'breakdown' },
    breakdown.map((line) => app.el('li', {},
      app.el('span', { text: line.label }),
      app.el('span', {
        class: `breakdown__value breakdown__value--${line.value >= 0 ? 'plus' : 'minus'}`,
        text: signed(line.value),
      }),
    )),
    app.el('li', { class: 'breakdown__sum' },
      app.el('span', { text: '추천점수' }),
      app.el('span', { text: `${sum}점` }),
    ),
  );
}

export function render(app) {
  const { state } = app;
  const pick = state.picked;
  const foot = TRANSPORT_FACE[state.transport] ?? '🚶';
  const topPick = state.top?.[0];

  // 완화까지 밟았는데도 후보가 없을 수 있다 (SPEC 7장). 크래시 대신 사정을 설명한다.
  if (!pick) return renderEmpty(app);

  function rejectHere() {
    app.go('S2b');
  }

  function visitHere() {
    state.visitTaste = null;
    state.visitWait = null;
    app.go('S3');
  }

  // [닫혀있어요] 는 이번 세션 하드필터에 즉시 편입하고 다시 뽑는다 (F11 · AC-21).
  function reportClosed() {
    const closed = pick.name;
    // 이번 세션 하드필터에 즉시 편입 → 다시 뽑으면 절대 안 나온다 (F11 · AC-21)
    state.session.closedTodayIds = [...state.session.closedTodayIds, pick.id];
    app.runRecommend();
    state.changeNote = `${closed} 은(는) 닫혀 있다고 해서 이번 세션에서 뺐어요.`;
    // 화면은 그대로 두고 내용만 바뀐다 — 무엇이 달라졌는지 봐야 하니까 화면이 움직이면 방해된다.
    app.go('S2', { transition: 'refresh' });
  }

  return app.el('section', { class: 'screen' },
    state.changeNote && app.el('p', { class: 'notice', text: state.changeNote }),
    state.relaxed && app.el('p', { class: 'notice', text: `조건을 조금 풀었어요 — ${state.relaxed.step}` }),

    // 처음 내밀 때는 자신만만하게, 다시 골라 온 거면 열심히 찾아본 표정으로.
    app.odi(state.changeNote ? 'search' : 'proud',
      app.el('h2', { class: 'screen__title', text: state.changeNote ? '다시 골라왔어요!' : '오디는 여기 추천!' }),
      app.el('p', { class: 'screen__hint', text: '아래 점수를 보면 왜 여기인지 알 수 있어요.' }),
    ),

    app.el('div', { class: 'card card--plain' },
      app.thumb(pick.category, 'lg'),
      app.el('div', { class: 'pick__head' },
        app.el('div', {},
          app.el('h3', { class: 'pick__name', text: pick.name }),
          app.el('p', { class: 'pick__meta', text: `${pick.category} · ${pick.sub_category}` }),
        ),
        app.el('span', { class: 'pick__total', text: `${pick.total}점` }),
      ),
      app.el('div', { class: 'badges' },
        app.el('span', { class: 'badge badge--brand', text: `${foot} ${minutes(pick.estimated_minutes)}분` }),
        app.el('span', { class: 'badge badge--accent', text: PRICE_MARK[pick.price_level] ?? '가격 미상' }),
      ),
    ),

    app.el('div', { class: 'card' },
      app.el('div', { class: 'field' },
        app.el('span', { class: 'field__label', text: '오디가 여기를 고른 이유' }),
        breakdownList(app, pick.breakdown),
      ),
    ),

    app.el('div', { class: 'card' },
      app.el('div', { class: 'field' },
        app.el('span', { class: 'field__label', text: '이것도 괜찮아요' }),
        app.el('ul', { class: 'alts' },
          state.alternatives.map((alt) => app.el('li', {},
            app.thumb(alt.category, 'sm'),
            app.el('div', { class: 'alts__body' },
              app.el('div', { class: 'alts__name', text: alt.name }),
              app.el('div', { class: 'alts__meta', text: `${alt.category} · ${foot} ${minutes(alt.estimated_minutes)}분` }),
            ),
            app.el('span', { class: 'alts__score', text: `${alt.total}점` }),
          )),
        ),
      ),
    ),

    app.el('p', {
      class: 'dummy-flag',
      text: `조건을 통과한 ${state.candidateCount}곳 중에서 골랐어요.`,
    }),

    // 최고점이 아닌 곳이 뽑히는 건 정상이다(M7 · softmax). 안 적어 두면
    // "왜 82점을 두고 81점을 골랐냐"는 질문에 화면이 대답을 못 한다.
    topPick && topPick.id !== pick.id && app.el('p', {
      class: 'dummy-flag',
      text: `최고점은 ${topPick.name} ${topPick.total}점이에요. `
        + '오디는 상위 5곳 중에서 점수에 비례한 확률로 골라요 — 매번 같은 집만 나오지 않게요.',
    }),

    app.el('div', { class: 'cta' },
      app.el('button', { class: 'btn btn--primary', type: 'button', text: '여기 갈래', onClick: visitHere }),
      app.el('div', { class: 'btn-row' },
        app.el('button', { class: 'btn', type: 'button', text: '이건 싫어', onClick: rejectHere }),
        app.el('button', { class: 'btn', type: 'button', text: '닫혀있어요', onClick: reportClosed }),
      ),
    ),
  );
}

/** 완화까지 다 밟았는데도 후보가 0곳일 때. 편식은 어떤 경우에도 안 푼다(AC-16). */
function renderEmpty(app) {
  const { state } = app;

  return app.el('section', { class: 'screen' },
    app.odi('search',
      app.el('h2', { class: 'screen__title', text: '조건에 맞는 곳이 없어요' }),
      app.el('p', {
        class: 'screen__hint',
        text: state.relaxed
          ? `${state.relaxed.step} — 그래도 후보가 없네요.`
          : '이동시간을 늘리거나 모드를 바꿔서 다시 해볼까요?',
      }),
    ),

    app.el('p', { class: 'dummy-flag', text: '싫어하는 음식(편식)은 어떤 경우에도 추천하지 않아요.' }),

    app.el('div', { class: 'cta' },
      app.el('button', {
        class: 'btn btn--primary', type: 'button', text: '조건 바꾸러 가기',
        onClick: () => app.go('S1'),
      }),
    ),
  );
}
