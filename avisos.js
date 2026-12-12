import { clearNoticeMarkers, NOTICE_PREFIX, rememberNotices } from './preferencias-cookies.js?v=1';
import { get, limitToLast, onValue, query, ref } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js';

function button(label, className, action) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = className;
  element.textContent = label;
  element.addEventListener('click', action);
  return element;
}

export function createNotices({ db, root, openFriends }) {
  const bell = root.querySelector('#notice-bell');
  const count = root.querySelector('#notice-count');
  const panel = root.querySelector('#notice-panel');
  const list = root.querySelector('#notice-list');
  const toast = root.querySelector('#notice-toast');
  const announcement = root.querySelector('#notice-announcement');
  let current = null;
  let toastTimer;

  function stored(uid) {
    try {
      localStorage.removeItem('avisos-amigos:' + uid);
      if (!rememberNotices()) {
        clearNoticeMarkers();
        return new Map();
      }
      return new Map(Object.entries(JSON.parse(localStorage.getItem(NOTICE_PREFIX + uid) || '{}')));
    } catch {
      return new Map();
    }
  }

  function remember(session, pair, id) {
    if (id === undefined || (session.seen.has(pair) && session.seen.get(pair) >= id)) return;
    session.seen.set(pair, id);
    try {
      if (!rememberNotices()) return;
      localStorage.setItem(NOTICE_PREFIX + session.uid, JSON.stringify(Object.fromEntries(session.seen)));
    } catch {}
  }

  function closePanel() {
    panel.hidden = true;
    bell.setAttribute('aria-expanded', 'false');
  }

  function open(entry) {
    closePanel();
    toast.hidden = true;
    openFriends(entry.kind === 'message' ? entry.peer : null);
  }

  function caption(session, entry) {
    const name = session.names.get(entry.peer) || 'uma pessoa';
    return entry.kind === 'message' ? 'Mensagem de ' + name : 'Pedido de amizade de ' + name;
  }

  function render(session) {
    if (session !== current) return;
    const entries = [...session.entries.values()].sort((a, b) => b.at - a.at);
    count.textContent = entries.length > 99 ? '99+' : String(entries.length);
    count.hidden = !entries.length;
    bell.setAttribute('aria-label', entries.length ? 'Avisos, ' + entries.length + ' pendentes' : 'Avisos');
    list.replaceChildren(...entries.map(entry => button(caption(session, entry), 'notice-item', () => open(entry))));
    if (!entries.length) list.textContent = 'Nenhum aviso pendente.';
  }

  function add(session, key, entry, notify) {
    session.entries.set(key, entry);
    render(session);
    if (!session.names.has(entry.peer)) {
      get(ref(db, 'social/profiles/' + entry.peer)).then(snapshot => {
        if (current !== session) return;
        session.names.set(entry.peer, snapshot.val()?.name || '');
        render(session);
      }).catch(() => {});
    }
    if (!notify) return;
    const text = entry.kind === 'message' ? 'Nova mensagem privada' : 'Novo pedido de amizade';
    announcement.textContent = text;
    toast.replaceChildren(
      button(text + ' · Ver', 'notice-toast-link', () => open(entry)),
      button('×', 'notice-dismiss', () => { toast.hidden = true; })
    );
    toast.lastElementChild.setAttribute('aria-label', 'Fechar aviso');
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toast.hidden = true; }, 7000);
  }

  function watch(session, pair, peer) {
    return onValue(query(ref(db, 'social/messages/' + pair), limitToLast(1)), snapshot => {
      if (session !== current) return;
      let last;
      snapshot.forEach(message => { last = { id: message.key, ...message.val() }; });
      if (!last) {
        if (!session.seen.has(pair)) remember(session, pair, '');
        return;
      }
      session.latest.set(pair, last);
      const unknown = !session.seen.has(pair);
      const seen = session.seen.get(pair) || '';
      if (unknown) remember(session, pair, '');
      if ((unknown && last.sentAt < session.startedAt) || last.from === session.uid || (session.active === peer && !document.hidden)) {
        remember(session, pair, last.id);
        session.entries.delete('m:' + pair);
        render(session);
        return;
      }
      if (last.id <= seen || session.entries.get('m:' + pair)?.id === last.id) return;
      add(session, 'm:' + pair, { kind: 'message', peer, id: last.id, at: last.sentAt }, true);
    }, () => {
      if (session !== current) return;
      session.entries.delete('m:' + pair);
      render(session);
    });
  }

  function read(peer) {
    const session = current;
    if (!session || !peer || document.hidden) return;
    const pair = [session.uid, peer].sort().join(':');
    const last = session.latest.get(pair);
    if (last) remember(session, pair, last.id);
    session.entries.delete('m:' + pair);
    render(session);
  }

  bell.addEventListener('click', () => {
    if (!current) return;
    panel.hidden = !panel.hidden;
    bell.setAttribute('aria-expanded', String(!panel.hidden));
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) {
      closePanel();
      bell.focus();
    }
  });
  document.addEventListener('click', event => {
    if (!panel.hidden && !root.contains(event.target)) closePanel();
  });
  document.addEventListener('visibilitychange', () => read(current?.active));

  return {
    start(uid) {
      if (current?.uid === uid) return;
      this.stop();
      current = { uid, seen: stored(uid), latest: new Map(), entries: new Map(), names: new Map(), watchers: new Map(), active: null, initialized: false, startedAt: Date.now() };
      root.hidden = false;
      render(current);
    },
    stop() {
      if (current) for (const unsubscribe of current.watchers.values()) unsubscribe();
      current = null;
      root.hidden = true;
      window.clearTimeout(toastTimer);
      toast.hidden = true;
      announcement.textContent = '';
      closePanel();
    },
    refresh(uid, relationships) {
      const session = current;
      if (session?.uid !== uid) return;
      for (const [pair, record] of relationships) {
        const peer = record.first === uid ? record.second : record.first;
        if (record.state === 'accepted') {
          if (!session.watchers.has(pair)) session.watchers.set(pair, watch(session, pair, peer));
        } else if (record.state === 'pending' && record.to === uid && !session.entries.has('p:' + pair)) {
          add(session, 'p:' + pair, { kind: 'request', peer, at: Date.now() }, session.initialized);
        }
      }
      for (const [pair, unsubscribe] of session.watchers) {
        if (relationships.get(pair)?.state === 'accepted') continue;
        unsubscribe();
        session.watchers.delete(pair);
        session.latest.delete(pair);
        session.entries.delete('m:' + pair);
      }
      for (const [entryKey, entry] of session.entries) {
        if (entry.kind !== 'request') continue;
        const record = relationships.get(entryKey.slice(2));
        if (record?.state !== 'pending' || record.to !== uid) session.entries.delete(entryKey);
      }
      session.initialized = true;
      render(session);
    },
    active(peer) {
      if (!current) return;
      current.active = peer;
      if (peer) read(peer);
    }
  };
}
