// shared/ui/s3b-learned.js — S3b 오디가 배운 것 (후기 작성 직후)
//
// 시연 ②의 마무리 화면. S3 에서 😋🤮·🟢🔴 을 저장한 **직후에만** 들른다.
//
// 이걸 S1(첫 화면)에 얹지 않는 이유: 첫 화면은 "오늘 뭐 먹지"를 묻는 자리다.
// 지난 방문의 학습 결과가 거기 붙어 있으면 매번 안 지운 잔상처럼 보이고,
// 정작 보여 주고 싶은 순간(방금 눌렀을 때)의 무게도 같이 흐려진다.

export function render(app) {
  const { state } = app;
  const change = state.rankChange;

  function backHome() {
    // 여기서 치우고 나간다. 첫 화면은 깨끗해야 한다.
    state.rankChange = null;
    state.changeNote = '';
    app.go('S1');
  }

  return app.el('section', { class: 'screen' },
    app.odi('love',
      app.el('h2', { class: 'screen__title', text: '오디가 배웠어요' }),
      app.el('p', {
        class: 'screen__hint',
        text: '알려주신 걸로 다음 추천이 이렇게 달라져요.',
      }),
    ),

    state.changeNote && app.el('p', { class: 'notice', text: state.changeNote }),

    change ? rankChangeCard(app, change) : app.el('p', {
      class: 'dummy-flag',
      text: '순위 변화를 계산하지 못했어요. 저장은 정상으로 됐습니다.',
    }),

    app.el('div', { class: 'cta' },
      app.el('button', {
        class: 'btn btn--primary', type: 'button', text: '처음으로',
        onClick: backHome,
      }),
    ),
  );
}

/**
 * 학습 전후 순위표 (F10 · 시연 ②).
 *
 * "가중치 -28" 은 뒷자리에서 안 보이고 의미도 안 와닿는다.
 * 같은 목록이 어떻게 다시 줄 섰는지를 나란히 놓으면 숫자를 안 읽어도 읽힌다.
 */
function rankChangeCard(app, change) {
  const at = (list) => list.find((c) => c.id === change.storeId);
  const beforeAt = at(change.before);
  const afterAt = at(change.after);

  const column = (title, rows) => app.el('div', { class: 'ranks__col' },
    app.el('div', { class: 'ranks__head', text: title }),
    app.el('ol', { class: 'ranks__list' },
      rows.map((row) => app.el('li', {
        class: `ranks__item${row.id === change.storeId ? ' ranks__item--mark' : ''}`,
      },
        app.el('span', { class: 'ranks__name', text: `${row.rank}. ${row.name}` }),
        app.el('span', { class: 'ranks__score', text: `${row.total}` }),
      )),
    ),
  );

  const verdict = afterAt
    ? `${change.storeName} ${beforeAt ? `${beforeAt.rank}위` : '순위 밖'} → ${afterAt.rank}위`
    : `${change.storeName} ${beforeAt ? `${beforeAt.rank}위` : ''} → 상위 5위 밖으로 밀렸어요`;

  return app.el('div', { class: 'card' },
    app.el('div', { class: 'field' },
      app.el('span', { class: 'field__label', text: '다음에 뽑을 때의 순위' }),
      app.el('div', { class: 'ranks' },
        column('전', change.before),
        column('후', change.after),
      ),
      app.el('p', { class: 'ranks__verdict', text: verdict }),
    ),
  );
}
