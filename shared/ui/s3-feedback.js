// shared/ui/s3-feedback.js — S3 방문 후 피드백
//
// 실제로 가보고 내린 판단이라 **강한** 신호다. F10 에서 taste/learning.js 의
// applyPostSignal(profile, storeId, category, feedback) 에 연결한다.
// feedback 문자열('tasty'|'bad'|'wait_green'|'wait_red')은 공통 약속이라 바꾸지 않는다.

const TASTE = [
  { value: 'tasty', emoji: '😋', label: '맛있었어요' },
  { value: 'bad', emoji: '🤮', label: '별로였어요' },
];

/** 가중치를 부호까지 보이게. 0 도 "0" 으로 찍어야 변화가 눈에 들어온다. */
function signed(value) {
  return value > 0 ? `+${value}` : `${value}`;
}

const WAIT = [
  { value: 'wait_green', emoji: '🟢', label: '바로 먹었어요' },
  { value: 'wait_red', emoji: '🔴', label: '많이 기다렸어요' },
];

/**
 * 이모지 두 개 중 하나 고르는 줄.
 * S1 의 segment 와 같은 이유로 화면을 다시 그리지 않는다 — 안 누른 줄까지 다시 튀면 산만하다.
 */
function emojiRow(app, options, current, onPick) {
  const buttons = options.map((option) => app.el('button', {
    class: 'emoji-btn',
    type: 'button',
    'aria-label': option.label,
    'aria-pressed': option.value === current ? 'true' : 'false',
    onClick: () => {
      onPick(option.value);
      buttons.forEach((button, index) => {
        button.setAttribute('aria-pressed', options[index].value === option.value ? 'true' : 'false');
      });
    },
  },
    app.el('span', { class: 'emoji-btn__face', text: option.emoji }),
    app.el('span', { text: option.label }),
  ));

  return app.el('div', { class: 'segment' }, buttons);
}

export function render(app) {
  const { state } = app;
  const isAnswered = () => state.visitTaste != null && state.visitWait != null;

  const hint = app.el('p', {
    class: 'screen__hint',
    text: isAnswered() ? '고마워요! 오디가 기억해 둘게요.' : '둘 다 알려주시면 오디가 기억할게요.',
  });

  // 먹고 온 직후엔 먹는 포즈, 피드백을 다 주면 고마워하는 하트 포즈로 바뀐다.
  const mascot = app.odi(isAnswered() ? 'love' : 'eating',
    app.el('h2', { class: 'screen__title', text: `${state.picked.name}, 어땠어요?` }),
    hint,
  );

  const saveButton = app.el('button', {
    class: 'btn btn--primary',
    type: 'button',
    text: '저장하고 결과 보기',
    disabled: !isAnswered(),
    onClick: finish,
  });

  /** 둘 다 골랐는지에 따라 안내 문구와 저장 버튼 잠금을 갱신한다. */
  function syncFooter() {
    const answered = isAnswered();
    saveButton.disabled = !answered;
    hint.textContent = answered ? '고마워요! 오디가 기억해 둘게요.' : '둘 다 알려주시면 오디가 기억할게요.';
    app.setOdiPose(mascot, answered ? 'love' : 'eating');
  }

  function finish() {
    const place = state.picked;
    const before = state.profile.storeWeights[place.id] ?? 0;

    // 맛과 웨이팅은 각각 따로 반영한다. 두 번 다 반환값을 받아 이어 붙여야 둘 다 남는다.
    let next = app.applyPostSignal(state.profile, place.id, place.category, state.visitTaste);
    next = app.applyPostSignal(next, place.id, place.category, state.visitWait);
    app.updateProfile(next);

    // 방문 이력은 learning.js 가 안 건드린다 — 최근 방문 감점·`도전` 모드 제외가 이걸 보므로
    // 여기서 한 줄 남긴다.
    app.updateProfile(app.recordVisit(place));

    const after = state.profile.storeWeights[place.id] ?? 0;
    state.changeNote = `${place.name} 가중치 ${signed(before)} → ${signed(after)} · 오디가 기억했어요`;

    // 숫자 하나로는 "배웠다"가 안 보인다. 학습 전후 순위표를 만들어 S1 이 나란히 보여 준다.
    // beforeTop 은 이 추천을 만들 때의 상위 5곳, afterTop 은 방금 배운 걸로 다시 뽑은 상위 5곳.
    const beforeTop = state.top ?? [];
    const afterTop = app.previewTop();
    const place5 = (list) => list.slice(0, 5).map((c, i) => ({
      rank: i + 1, id: c.id, name: c.name, total: c.total,
    }));

    state.rankChange = {
      storeId: place.id,
      storeName: place.name,
      before: place5(beforeTop),
      after: place5(afterTop),
    };

    state.visitTaste = null;
    state.visitWait = null;
    // 첫 화면이 아니라 전용 화면에서 보여 준다 — 방금 누른 순간에 붙어 있어야 무게가 산다.
    app.go('S3b');
  }

  return app.el('section', { class: 'screen' },
    mascot,

    app.el('div', { class: 'card' },
      app.el('div', { class: 'field' },
        app.el('span', { class: 'field__label', text: '맛' }),
        emojiRow(app, TASTE, state.visitTaste, (value) => { state.visitTaste = value; syncFooter(); }),
      ),
    ),

    app.el('div', { class: 'card' },
      app.el('div', { class: 'field' },
        app.el('span', { class: 'field__label', text: '웨이팅' }),
        emojiRow(app, WAIT, state.visitWait, (value) => { state.visitWait = value; syncFooter(); }),
      ),
    ),

    app.el('p', {
      class: 'dummy-flag',
      text: '고르신 내용은 바로 저장돼요. 새로고침해도 남아 있어요.',
    }),
    app.el('div', { class: 'cta' }, saveButton),
  );
}
