// shared/ui/s2b-reject.js — S2b 거부 이유 (v2 의 핵심 화면)
//
// 안 가보고 내린 판단이라 **약한** 신호다. taste/learning.js 의
// applyPreSignal(profile, reason, target) 을 부른다. reason 문자열은 공통 약속이므로
// 임의로 바꾸지 않는다 — OWNERS.md 「공통 약속」 표 참고.
//
// 화면에 띄우는 "무엇이 바뀌었는지" 1줄은 여기서 지어내지 않는다.
// applyPreSignal 이 sessionEffects.message 로 만들어 준다 — 실제 갱신 내용과 어긋날 일이 없다.

const REASONS = [
  { value: 'too_far', label: '너무 멀어' },
  { value: 'not_today', label: '안 당겨' },
  { value: 'ate_recently', label: '최근에 먹었어' },
];

export function render(app) {
  const { state } = app;
  const rejected = state.picked;

  function choose(reason) {
    // applyPreSignal 은 원본을 안 고치고 새 profile 을 돌려준다. 받아서 덮어써야 학습이 남는다.
    const { profile, sessionEffects } = app.applyPreSignal(state.profile, reason.value, {
      maxMinutes: state.session.maxMinutesOverride ?? state.maxMinutes,
      category: rejected.category,
      subCategory: rejected.sub_category,
    });
    app.updateProfile(profile);

    // sessionEffects 는 저장하지 않는다 — 이번 세션에만 사는 값이다.
    if (sessionEffects.maxMinutes != null) {
      state.session.maxMinutesOverride = sessionEffects.maxMinutes;
    }
    if (sessionEffects.excludeCategory) {
      state.session.rejectedCategories = [
        ...state.session.rejectedCategories, sessionEffects.excludeCategory,
      ];
    }
    if (sessionEffects.excludeSubCategory) {
      state.session.rejectedSubCategories = [
        ...state.session.rejectedSubCategories, sessionEffects.excludeSubCategory,
      ];
    }

    app.runRecommend();
    state.changeNote = `${rejected.name} 대신 다시 골랐어요 — ${sessionEffects.message}`;
    app.go('S2');
  }

  return app.el('section', { class: 'screen' },
    app.odi('curious',
      app.el('h2', { class: 'screen__title', text: `${rejected.name}, 왜 별로예요?` }),
      app.el('p', { class: 'screen__hint', text: '알려주시면 오디가 바로 다시 골라요.' }),
    ),

    app.el('div', { class: 'btn-col' },
      REASONS.map((reason) => app.el('button', {
        class: 'row-btn', type: 'button',
        onClick: () => choose(reason),
      },
        app.el('span', { text: reason.label }),
        chevron(app),
      )),
    ),

    app.el('div', { class: 'cta' },
      app.el('button', {
        class: 'btn btn--ghost', type: 'button', text: '그냥 돌아가기',
        onClick: () => app.go('S2'),
      }),
    ),
  );
}

/** 목록형 버튼 오른쪽 꺾쇠. 글자가 아니라서 버튼 텍스트를 오염시키지 않는다. */
function chevron(app) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'row-btn__chev');

  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M9 5l7 7-7 7');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');

  svg.append(path);
  return svg;
}
