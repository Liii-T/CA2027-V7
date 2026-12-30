/* Shared record actions and horizontal list gestures. */
function memberAvatarHtml(idOrLabel) {
  const members = V7.meta()?.members || [];
  const member = members.find(person => person.id === idOrLabel || person.label === idOrLabel);
  const source = [member?.settingsAvatar, member?.avatar].find(value =>
    typeof value === 'string' && /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+={0,2}$/i.test(value)
  );
  const label = member?.label || String(idOrLabel || '旅伴');
  return `<span class="member-avatar" aria-hidden="true"><span>${esc(label.slice(0,1))}</span>${source ? `<img src="${esc(source)}" alt="" onerror="this.remove()">` : ''}</span>`;
}

const RECORD_ACTION_PATHS = {
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  edit: '<path d="m4 16 13-13a2.83 2.83 0 0 1 4 4L8 20l-5 1z"/><path d="m14.5 5.5 4 4"/>',
  complete: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  cancel: '<path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2"/><rect x="8" y="2" width="8" height="4" rx="1"/><path d="m9 11 6 6m0-6-6 6"/>',
  restore: '<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
  delete: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6m4-6v6"/>',
  files: '<path d="m21 11-9 9a6 6 0 0 1-8-8l9-9a4 4 0 0 1 6 6l-9 9a2 2 0 0 1-3-3l8-8"/>',
  offline: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6"/>',
  bind: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2"/>'
};

function recordActionIcon(name) {
  return `<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${RECORD_ACTION_PATHS[name] || RECORD_ACTION_PATHS.more}</svg>`;
}

function cardMenuButton(kind,id,title) {
  return `<button type="button" class="record-menu-button" data-card-menu="${esc(kind)}" data-record-id="${esc(id)}" aria-label="${esc(title)}的更多操作" title="更多操作" aria-haspopup="menu" aria-expanded="false" aria-controls="record-action-menu">${recordActionIcon('more')}</button>`;
}

function cardSwipeActions(kind,id,title) {
  return `<div class="swipe-actions" aria-hidden="true" inert>
    <button type="button" class="swipe-edit" data-record-action="edit" data-record-kind="${esc(kind)}" data-record-id="${esc(id)}" aria-label="編輯${esc(title)}">${recordActionIcon('edit')}</button>
    <button type="button" class="swipe-delete" data-record-action="delete" data-record-kind="${esc(kind)}" data-record-id="${esc(id)}" aria-label="刪除${esc(title)}">${recordActionIcon('delete')}</button>
  </div>`;
}

const CardActions = (() => {
  let popup = null;
  let opener = null;
  let openerRect = null;
  let openedCard = null;
  let gesture = null;
  let blockedClick = null;
  const revealWidth = 96;

  function closeMenu(restoreFocus = false) {
    const previous = opener;
    popup?.remove();
    popup = null;
    opener = null;
    openerRect = null;
    previous?.setAttribute('aria-expanded','false');
    if (restoreFocus && previous?.isConnected) previous.focus({preventScroll:true});
  }

  function setCardOpen(card, open) {
    if (open && openedCard && openedCard !== card) setCardOpen(openedCard,false);
    card.classList.toggle('swipe-open',open);
    const actions = card.querySelector('.swipe-actions');
    if (actions) {
      actions.inert = !open;
      actions.setAttribute('aria-hidden',String(!open));
    }
    openedCard = open ? card : openedCard === card ? null : openedCard;
  }

  function close() {
    closeMenu();
    if (openedCard) setCardOpen(openedCard,false);
  }

  function itemsFor(kind,record) {
    if (kind === 'plans') return [
      {action:'edit', label:'編輯', icon:'edit'},
      {action:'complete', label:record.state === 'done' ? '撤銷完成' : '已完成行程', icon:'complete', disabled:record.state === 'cancelled'},
      record.state === 'cancelled'
        ? {action:'restore', label:'恢復行程', icon:'restore'}
        : {action:'cancel', label:'取消行程', icon:'cancel'},
      {action:'delete', label:'刪除行程', icon:'delete', danger:true}
    ];
    const items = [
      {action:'edit', label:'編輯', icon:'edit'},
      {action:'delete', label:'刪除', icon:'delete', danger:true}
    ];
    if (kind === 'tickets') {
      items.push(
        {action:'files', label:'查看附件', icon:'files'},
        {action:'offline', label:V7.hasTicket(record.id) ? '移除離線保存' : '離線保存', icon:'offline', disabled:!record.fileId},
        {action:'bind', label:'綁定行程', icon:'bind'}
      );
    }
    if (kind === 'expenses') items.push({action:'files', label:'附圖', icon:'files'});
    if (['exp','food','hotel'].includes(kind)) {
      const my = rec('votes',record.id + '-' + V7.memberId());
      items.push(...VOTE_OPTIONS.map(([choice,emoji,label],index) => ({
        action:'vote-' + choice, label, emoji, vote:true, groupStart:index === 0,
        selected:!!my && !my.deleted && my.choice === choice
      })));
    }
    return items;
  }

  function ticketUploadSummary(record) {
    if (!record.fileId) return '';
    // Only the file creation event marks a completed upload. A ticket edit,
    // Drive revision, or Sheet polling time does not establish that time.
    const file = rec('files',record.fileId);
    const upload = file?.seq > 0 && V7.data().history?.find(event =>
      event.seq === file.seq && event.kind === 'files' && event.action === '新增' &&
      event.opId?.startsWith('upload-')
    );
    if (upload && Number.isFinite(upload.time) && upload.time > 0) {
      const when = new Date(upload.time);
      if (Number.isFinite(when.getTime())) {
        return '上傳時間 ' + when.toLocaleString('zh-TW', {
          year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'
        });
      }
    }
    // Sheet uploads and older tickets may have a date without a time.
    const stamp = String(record.createdAt || '').trim();
    if (!stamp) return '';
    const label = /\d{1,2}:\d{2}/.test(stamp) ? '上傳時間 ' : '上傳日期 ';
    return label + stamp.replace(/(\d{1,2}:\d{2}):\d{2}(?:\.\d+)?/,'$1');
  }

  function planEditSummary(record) {
    const members = V7.meta()?.members || [];
    const member = value => members.find(person => person.id === value || person.label === value);
    // A record sequence identifies its latest mutation, including multi-record
    // operations. Never substitute the time at which a Sheet change was polled.
    const event = record.seq > 0 ? V7.data().history?.find(item => item.seq === record.seq) : null;
    if (event?.source === 'sheet' || event?.actor === 'sheet') return 'Google Sheet 更新';
    const person = member(event ? event.actor : record.editor);
    if (!person) return '';
    if (!event || typeof event.time !== 'number' || !Number.isFinite(event.time) || event.time <= 0) return person.label;
    const when = new Date(event.time), now = new Date();
    if (Number.isNaN(when.getTime())) return person.label;
    const sameDay = (a,b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    const yesterday = new Date(now.getFullYear(),now.getMonth(),now.getDate()-1);
    const date = sameDay(when,now) ? '今天' : sameDay(when,yesterday) ? '昨天' : `${when.getFullYear() === now.getFullYear() ? '' : when.getFullYear()+'/'}${when.getMonth()+1}/${when.getDate()}`;
    const time = `${String(when.getHours()).padStart(2,'0')}:${String(when.getMinutes()).padStart(2,'0')}`;
    return `${person.label} · ${date} ${time} 編輯`;
  }

  function open(button) {
    if (button === opener) { closeMenu(true); return; }
    close();
    const kind = button.dataset.cardMenu;
    const id = button.dataset.recordId;
    const record = rec(kind,id);
    if (!record || record.deleted || (kind === 'wardrobe' && record.owner !== V7.memberId())) return;
    opener = button;
    popup = document.createElement('div');
    popup.id = 'record-action-menu';
    popup.className = 'record-popup-menu';
    popup.setAttribute('role','menu');
    popup.setAttribute('aria-label',(record.title || record.name) + '的操作');
    popup.innerHTML = itemsFor(kind,record).map(item =>
      `${item.groupStart ? '<div class="record-popup-heading" role="presentation">我的旅伴意願</div>' : ''}<button type="button" role="${item.vote ? 'menuitemcheckbox' : 'menuitem'}" ${item.vote ? `aria-checked="${item.selected}"` : ''} class="record-popup-item${item.danger ? ' danger' : ''}${item.selected ? ' selected' : ''}" data-record-action="${item.action}" data-record-kind="${esc(kind)}" data-record-id="${esc(id)}" ${item.disabled ? 'disabled' : ''}>${item.emoji ? `<span class="record-popup-emoji" aria-hidden="true">${item.emoji}</span>` : recordActionIcon(item.icon)}<span>${item.label}</span>${item.selected ? '<span class="record-popup-current">已選</span>' : ''}</button>`
    ).join('');
    const summary = kind === 'plans' ? planEditSummary(record) :
      kind === 'tickets' ? ticketUploadSummary(record) : '';
    if (summary) {
      const footer = document.createElement('div');
      footer.className = 'record-popup-footer';
      footer.id = 'record-action-summary';
      footer.textContent = summary;
      popup.append(footer);
      popup.setAttribute('aria-describedby',footer.id);
    }
    document.body.append(popup);
    button.setAttribute('aria-expanded','true');
    const rect = button.getBoundingClientRect();
    openerRect = rect;
    const bounds = popup.getBoundingClientRect();
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft || 0;
    const top = viewport?.offsetTop || 0;
    const width = viewport?.width || innerWidth;
    const height = viewport?.height || innerHeight;
    const preferredLeft = rect.right-bounds.width;
    popup.style.left = Math.max(left+8,Math.min(preferredLeft,left+width-bounds.width-8)) + 'px';
    popup.style.top = Math.max(top+8,Math.min(rect.bottom+6,top+height-bounds.height-8)) + 'px';
    popup.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  }

  function act(kind,id,action) {
    const record = rec(kind,id);
    if (!record || record.deleted || (kind === 'wardrobe' && record.owner !== V7.memberId())) return;
    if (['exp','food','hotel'].includes(kind) && action.startsWith('vote-')) { voteTrip(kind,id,action.slice(5),false); return; }
    if (action === 'delete') { askRemove(kind,id); return; }
    if (action === 'files') { manageFiles(kind,id); return; }
    if (action === 'offline') { V7.toggleTicket(id); return; }
    if (action === 'bind') { bindTicket(id); return; }
    if (kind === 'plans') {
      if (action === 'complete') quickPlanStatus(id);
      else if (action === 'cancel') cancelPlan(id);
      else if (action === 'restore') restorePlan(id);
      else if (action === 'edit') editPlan(id);
      return;
    }
    if (action !== 'edit') return;
    if (['exp','food','hotel'].includes(kind)) editTrip(kind,id);
    else if (kind === 'todo') editTodo(id);
    else if (kind === 'tickets') editTicket(id);
    else if (kind === 'wardrobe') editWardrobe(id);
    else if (kind === 'expenses') editExpense(id);
  }

  document.addEventListener('click',event => {
    if (blockedClick && Date.now() < blockedClick.until && blockedClick.card.contains(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const trigger = event.target.closest('[data-card-menu]');
    if (trigger) {
      event.preventDefault();
      event.stopPropagation();
      open(trigger);
      return;
    }
    const action = event.target.closest('[data-record-action]');
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    closeMenu(true);
    if (openedCard) setCardOpen(openedCard,false);
    act(action.dataset.recordKind,action.dataset.recordId,action.dataset.recordAction);
  },true);

  document.addEventListener('keydown',event => {
    if (!popup) {
      if (event.key === 'Escape' && openedCard) setCardOpen(openedCard,false);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeMenu(true);
      return;
    }
    if (event.key === 'Tab') { closeMenu(true); return; }
    const controls = [...popup.querySelectorAll('button:not(:disabled)')];
    let index = controls.indexOf(document.activeElement);
    if (event.key === 'ArrowDown') index = (index+1)%controls.length;
    else if (event.key === 'ArrowUp') index = (index+controls.length-1)%controls.length;
    else if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = controls.length-1;
    else return;
    event.preventDefault();
    event.stopImmediatePropagation();
    controls[index]?.focus();
  },true);

  document.addEventListener('pointerdown',event => {
    if (popup && !popup.contains(event.target) && !opener?.contains(event.target)) closeMenu();
    const card = event.target.closest('.swipe-card');
    if (openedCard && card !== openedCard) setCardOpen(openedCard,false);
    if (!card || event.button !== 0 || !event.isPrimary || V7.readOnly || !V7.isMember() ||
        document.querySelector('.main').dataset.cardLayout !== 'list' ||
        event.target.closest('button,a,input,select,textarea,.drag-handle')) return;
    gesture = {card,id:event.pointerId,x:event.clientX,y:event.clientY,initial:card.classList.contains('swipe-open') ? -revealWidth : 0,offset:0,locked:false};
  });

  document.addEventListener('pointermove',event => {
    if (!gesture || event.pointerId !== gesture.id) return;
    if (!gesture.card.isConnected) { gesture = null; return; }
    const dx = event.clientX-gesture.x;
    const dy = event.clientY-gesture.y;
    if (!gesture.locked) {
      if (Math.abs(dx)<8 && Math.abs(dy)<8) return;
      if (Math.abs(dy) >= Math.abs(dx) || (dx>0 && !gesture.initial)) { gesture = null; return; }
      gesture.locked = true;
      gesture.card.setPointerCapture(event.pointerId);
      gesture.card.classList.add('swiping');
    }
    event.preventDefault();
    gesture.offset = Math.max(-revealWidth,Math.min(0,gesture.initial+dx));
    gesture.card.querySelector('.swipe-content').style.transform = `translateX(${gesture.offset}px)`;
  },{passive:false});

  function finishGesture(event,cancelled=false) {
    if (!gesture || event.pointerId !== gesture.id) return;
    const current = gesture;
    gesture = null;
    if (!current.locked) return;
    current.card.classList.remove('swiping');
    current.card.querySelector('.swipe-content')?.style.removeProperty('transform');
    if (current.card.hasPointerCapture(event.pointerId)) current.card.releasePointerCapture(event.pointerId);
    setCardOpen(current.card,cancelled ? current.initial<0 : current.offset < -revealWidth/3);
    blockedClick = {card:current.card,until:Date.now()+350};
  }

  document.addEventListener('pointerup',event => finishGesture(event));
  document.addEventListener('pointercancel',event => finishGesture(event,true));
  document.addEventListener('scroll',event => {
    if (!popup || popup.contains(event.target) || !openerRect) return;
    const rect = opener?.getBoundingClientRect();
    if (!rect || Math.abs(rect.top-openerRect.top)>.5 || Math.abs(rect.left-openerRect.left)>.5) closeMenu();
  },true);
  window.addEventListener('resize',close);
  window.addEventListener('blur',close);
  new MutationObserver(() => {
    if (document.body.dataset.access !== 'member') close();
  }).observe(document.body,{attributes:true,attributeFilter:['data-access']});
  return {open,close};
})();
