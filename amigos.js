import { paintSocialAvatar, socialAvatar } from './avatar-social.js?v=1';
import {
  get, limitToLast, onDisconnect, onValue, orderByChild, equalTo, push,
  query, ref, remove, runTransaction, serverTimestamp, set, update
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js';

const UID = /^[A-Za-z0-9_-]{1,128}$/;
const FRESH_FOR = 150_000;
const HEARTBEAT_EVERY = 45_000;
const HISTORY_LIMIT = 100;
const sortByName = new Intl.Collator('pt-BR', { sensitivity: 'base' });
const clock = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
const pairId = (first, second) => [first, second].sort().join(':');

function node(tag, className, value) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (value !== undefined) el.textContent = value;
  return el;
}

function action(label, className, handler) {
  const button = node('button', className, label);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}

function hasFreshConnection(connections, now) {
  return Object.values(connections || {}).some(time => Number.isFinite(time) && now - time < FRESH_FOR);
}

export function createFriends({ db, root, notices }) {
  const ui = id => root.querySelector('#' + id);
  const lookup = ui('friends-lookup');
  const chat = ui('friends-chat');
  const feed = ui('friends-messages');
  const text = ui('friends-message');
  const recipientCode = ui('friends-add-code');
  const ownCode = ui('friends-own-code');
  const feedback = ui('friends-feedback');
  const chatStatus = ui('friends-chat-status');
  const submit = ui('friends-send');
  const network = ui('friends-network');

  let session = null;
  let visible = false;
  let generation = 0;

  function path(relative) {
    return ref(db, 'social/' + relative);
  }

  function labelFor(current, uid) {
    return current.peers.get(uid)?.name || 'Estudante';
  }

  function say(element, value, error = false) {
    element.textContent = value;
    element.classList.toggle('friends-error', error);
  }

  function updateControls(current) {
    const connected = current.connected && current.ready;
    submit.disabled = !connected || !text.value.trim() || current.sending;
    for (const button of root.querySelectorAll('[data-friends-write]')) {
      button.disabled = !connected;
    }
    ui('friends-find').disabled = !connected || lookup.hidden === false;
    network.hidden = !current.ready || current.connected;
  }

  function presenceLabel(current, uid) {
    const peer = current.peers.get(uid);
    if (!current.connected || !peer?.presenceLoaded) return 'Status indisponível';
    return hasFreshConnection(peer.presence, Date.now() + current.offset) ? 'Online' : 'Offline';
  }

  function updatePresence(current) {
    if (session !== current || !visible) return;
    for (const item of root.querySelectorAll('[data-friends-presence]')) {
      const label = presenceLabel(current, item.dataset.friendsPresence);
      item.dataset.status = label === 'Online' ? 'online' : label === 'Offline' ? 'offline' : 'unknown';
      item.textContent = label;
    }
  }

  function resetChat(current) {
    current.chatStop?.();
    current.chatStop = null;
    current.active = null;
    notices.active(null);
    current.messages = new Map();
    chat.hidden = true;
    ui('friends-chat-empty').hidden = false;
    feed.replaceChildren();
    text.value = '';
    say(chatStatus, '');
  }

  function watchPeer(current, uid, accepted) {
    let peer = current.peers.get(uid);
    if (!peer) {
      peer = { name: '', presence: null, presenceLoaded: false };
      current.peers.set(uid, peer);
      peer.profileStop = onValue(path('profiles/' + uid), snap => {
        if (session !== current || !current.peers.has(uid)) return;
        const profile = snap.val() || {};
        peer.name = profile.name || '';
        peer.avatar = profile.avatar;
        render(current);
      }, () => {});
    }
    if (accepted && !peer.presenceStop) {
      peer.presenceStop = onValue(path('presence/' + uid), snap => {
        peer.presenceLoaded = true;
        peer.presence = snap.val();
        updatePresence(current);
      }, () => {
        peer.presenceLoaded = false;
        updatePresence(current);
      });
    } else if (!accepted && peer.presenceStop) {
      peer.presenceStop();
      peer.presenceStop = null;
      peer.presenceLoaded = false;
    }
  }

  function relationships(current) {
    return new Map([...current.first, ...current.second]);
  }

  function reconcile(current) {
    if (session !== current || !visible) return;
    const related = new Map();
    for (const record of relationships(current).values()) {
      const uid = record.first === current.uid ? record.second : record.first;
      if (UID.test(uid)) related.set(uid, record.state === 'accepted');
    }
    for (const [uid, peer] of current.peers) {
      if (related.has(uid)) continue;
      peer.profileStop?.();
      peer.presenceStop?.();
      current.peers.delete(uid);
    }
    for (const [uid, accepted] of related) watchPeer(current, uid, accepted);
    if (current.active && !related.get(current.active)) resetChat(current);
    render(current);
  }

  function person(current, uid, record) {
    const item = node('li', 'friends-person');
    const identity = node('div', 'friends-person-name');
    identity.append(node('strong', '', labelFor(current, uid)));
    const buttons = node('div', 'friends-person-actions');
    function write(label, className, handler) {
      const button = action(label, className, handler);
      button.dataset.friendsWrite = '';
      button.dataset.friendsAction = uid + ':' + label;
      buttons.append(button);
    }
    if (record.state === 'accepted') {
      const status = node('span', 'friends-presence');
      status.dataset.friendsPresence = uid;
      identity.append(status);
      const open = action('Conversar', 'friends-button primary', () => openChat(current, uid));
      open.setAttribute('aria-pressed', String(current.active === uid));
      open.dataset.friendsAction = uid + ':Conversar';
      buttons.append(open);
    } else if (record.to === current.uid) {
      write('Aceitar', 'friends-button primary', () => changeRequest(current, uid, 'accept'));
      write('Recusar', 'friends-button secondary', () => changeRequest(current, uid, 'remove'));
    } else {
      identity.append(node('span', 'muted', 'Aguardando resposta'));
      write('Cancelar', 'friends-button secondary', () => changeRequest(current, uid, 'remove'));
    }
    const personCard = node('div', 'friends-person-identity');
    personCard.append(socialAvatar(labelFor(current, uid), current.peers.get(uid)?.avatar), identity);
    item.append(personCard, buttons);
    return item;
  }

  function render(current) {
    if (session !== current || !visible) return;
    const groups = { friends: [], incoming: [], outgoing: [] };
    for (const record of relationships(current).values()) {
      const uid = record.first === current.uid ? record.second : record.first;
      const group = record.state === 'accepted' ? 'friends' : record.to === current.uid ? 'incoming' : 'outgoing';
      groups[group].push({ uid, record });
    }
    for (const [group, members] of Object.entries(groups)) {
      members.sort((a, b) => sortByName.compare(labelFor(current, a.uid), labelFor(current, b.uid)));
      const list = ui('friends-' + group);
      const previousFocus = list.contains(document.activeElement) ? document.activeElement.dataset.friendsAction : null;
      list.replaceChildren(...members.map(({ uid, record }) => person(current, uid, record)));
      if (previousFocus) {
        const restored = [...list.querySelectorAll('button')].find(button => button.dataset.friendsAction === previousFocus);
        restored?.focus({ preventScroll: true });
      }
      const empty = ui('friends-' + group + '-empty');
      empty.hidden = members.length > 0;
      if (group === 'friends') {
        empty.textContent = current.unavailable ? 'Não foi possível carregar a lista.' : current.loaded.size === 2 ? 'Adicione alguém pelo código de amizade.' : 'Carregando amigos…';
      }
    }
    if (current.active) {
      const name = labelFor(current, current.active);
      const avatar = current.peers.get(current.active)?.avatar;
      ui('friends-chat-name').textContent = name;
      paintSocialAvatar(ui('friends-chat-avatar'), name, avatar);
      for (const slot of feed.querySelectorAll('.social-avatar')) paintSocialAvatar(slot, name, avatar);
      ui('friends-chat-presence').dataset.friendsPresence = current.active;
    }
    updatePresence(current);
    updateControls(current);
  }

  async function changeRequest(current, uid, operation) {
    if (session !== current || !current.connected) return;
    const target = path('friendships/' + pairId(current.uid, uid));
    try {
      if (operation === 'accept') {
        await update(target, { state: 'accepted' });
      } else {
        await remove(target);
      }
      if (session === current) say(feedback, operation === 'accept' ? 'Pedido aceito. Vocês já podem conversar.' : 'Solicitação atualizada.');
    } catch {
      if (session === current) say(feedback, 'Não foi possível atualizar a solicitação. Confira a lista e tente novamente.', true);
    }
  }

  function messageElement(current, message, mine) {
    const row = node('li', 'friends-message-row' + (mine ? ' friends-message-row-mine' : ''));
    const item = node('div', 'friends-bubble' + (mine ? ' friends-bubble-mine' : ''));
    const date = new Date(message.sentAt);
    const time = node('time', '', clock.format(date));
    time.dateTime = date.toISOString();
    time.title = day.format(date) + ' às ' + clock.format(date);
    item.append(node('p', '', message.text), time);
    if (!mine) row.append(socialAvatar(labelFor(current, message.from), current.peers.get(message.from)?.avatar));
    row.append(item);
    return row;
  }

  function displayMessages(current, snapshot) {
    const bottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 85;
    const oldHeight = feed.scrollHeight;
    const markers = new Map([...feed.querySelectorAll('[data-friends-day]')].map(el => [el.dataset.friendsDay, el]));
    const next = new Map();
    let added = false;
    let latestFromMe = false;
    let previousDay = '';
    const list = [];
    snapshot.forEach(child => {
      const message = child.val();
      if (typeof message.text !== 'string' || !Number.isFinite(message.sentAt)) return;
      const mine = message.from === current.uid;
      const existing = current.messages.get(child.key);
      const bubble = existing || messageElement(current, message, mine);
      const dateLabel = day.format(message.sentAt);
      if (dateLabel !== previousDay) {
        const marker = markers.get(dateLabel) || node('li', 'friends-day', dateLabel);
        marker.dataset.friendsDay = dateLabel;
        list.push(marker);
        previousDay = dateLabel;
      }
      list.push(bubble);
      next.set(child.key, bubble);
      added ||= !existing;
      latestFromMe = mine;
    });
    const firstLoad = !current.messages.size;
    current.messages = next;
    ui('friends-no-messages').hidden = next.size > 0;
    ui('friends-history-limit').hidden = next.size < HISTORY_LIMIT;
    const keep = new Set(list);
    for (const child of [...feed.children]) {
      if (!keep.has(child)) child.remove();
    }
    list.forEach((child, index) => {
      if (feed.children[index] !== child) feed.insertBefore(child, feed.children[index] || null);
    });
    if (bottom || firstLoad || (added && latestFromMe)) feed.scrollTop = feed.scrollHeight;
    else feed.scrollTop += Math.max(0, feed.scrollHeight - oldHeight);
  }

  function openChat(current, uid) {
    if (session !== current || current.active === uid) return;
    if (relationships(current).get(pairId(uid, current.uid))?.state !== 'accepted') return;
    resetChat(current);
    current.active = uid;
    notices.active(uid);
    chat.hidden = false;
    ui('friends-chat-empty').hidden = true;
    ui('friends-no-messages').hidden = true;
    ui('friends-history-limit').hidden = true;
    say(chatStatus, 'Carregando conversa…');
    render(current);
    current.chatStop = onValue(query(path('messages/' + pairId(current.uid, uid)), limitToLast(HISTORY_LIMIT)), snap => {
      if (session !== current || current.active !== uid) return;
      say(chatStatus, '');
      displayMessages(current, snap);
    }, () => {
      if (session === current && current.active === uid) {
        feed.replaceChildren();
        say(chatStatus, 'Esta conversa não está disponível.', true);
      }
    });
    if (window.matchMedia('(max-width: 680px)').matches) chat.scrollIntoView({ block: 'start' });
    ui('friends-chat-name').focus({ preventScroll: true });
  }

  function leave(current) {
    visible = false;
    resetChat(current);
    for (const peer of current.peers.values()) {
      peer.profileStop?.();
      peer.presenceStop?.();
    }
    current.peers.clear();
    recipientCode.value = '';
    lookup.hidden = true;
    lookup.replaceChildren();
    say(feedback, '');
  }

  function watchRelationships(current) {
    if (current.relationshipStops.length) return;
    for (const field of ['first', 'second']) {
      const source = query(path('friendships'), orderByChild(field), equalTo(current.uid));
      current.relationshipStops.push(onValue(source, snap => {
        if (session !== current) return;
        current[field] = new Map(Object.entries(snap.val() || {}));
        current.loaded.add(field);
        if (current.loaded.size === 2) notices.refresh(current.uid, relationships(current));
        reconcile(current);
      }, () => {
        if (session === current && visible) {
          current.loaded.add(field);
          say(feedback, 'Não foi possível carregar sua lista de amigos.', true);
        }
      }));
    }
  }

  function setConnection(current, connected) {
    if (session !== current) return;
    current.connected = connected;
    window.clearInterval(current.heartbeat);
    const sequence = ++current.sequence;
    current.connection = null;
    updateControls(current);
    updatePresence(current);
    if (!connected) return;
    const connection = push(path('presence/' + current.uid));
    const disconnect = onDisconnect(connection);
    async function register() {
      await disconnect.remove();
      if (session !== current || sequence !== current.sequence || !current.connected) return;
      current.connection = connection;
      await set(connection, serverTimestamp());
      if (session !== current || sequence !== current.sequence) {
        await remove(connection).catch(() => {});
        return;
      }
      current.heartbeat = window.setInterval(() => {
        set(connection, serverTimestamp()).catch(() => {});
        updatePresence(current);
      }, HEARTBEAT_EVERY);
    }
    register().catch(() => {});
  }

  function updateName(user) {
    const name = (user.displayName || '').trim().slice(0, 40) || 'Estudante';
    return update(path('profiles/' + user.uid), { name }).catch(error => {
      if (session?.uid === user.uid && !session.ready) {
        session.unavailable = true;
        say(feedback, 'A aba Amigos está indisponível no momento.', true);
      }
      return error;
    });
  }

  async function start(user) {
    if (session?.uid === user?.uid) return;
    const run = ++generation;
    await clearSession();
    if (run !== generation || !user?.uid || !UID.test(user.uid)) return;
    const current = {
      uid: user.uid, ready: false, connected: false, offset: 0, sequence: 0,
      first: new Map(), second: new Map(), peers: new Map(), messages: new Map(),
      active: null, loaded: new Set(), relationshipStops: [], sending: false
    };
    session = current;
    notices.start(user.uid);
    ownCode.value = user.uid;
    try {
      const name = (user.displayName || '').trim().slice(0, 40) || 'Estudante';
      await runTransaction(path('profiles/' + user.uid), existing => existing || { name });
      if (session !== current) return;
      current.ready = true;
      current.connectionStop = onValue(ref(db, '.info/connected'), snap => setConnection(current, snap.val() === true));
      current.offsetStop = onValue(ref(db, '.info/serverTimeOffset'), snap => {
        current.offset = Number(snap.val()) || 0;
        updatePresence(current);
      });
      watchRelationships(current);
    } catch {
      if (session === current) {
        current.unavailable = true;
        say(feedback, 'A aba Amigos está indisponível no momento.', true);
      }
    }
  }

  function stop() {
    generation++;
    return clearSession();
  }

  async function clearSession() {
    const current = session;
    if (!current) return;
    session = null;
    leave(current);
    for (const unsubscribe of current.relationshipStops) unsubscribe();
    notices.stop();
    current.connectionStop?.();
    current.offsetStop?.();
    window.clearInterval(current.heartbeat);
    ownCode.value = '';
    if (current.connection) {
      const cleanup = remove(current.connection).catch(() => {});
      let deadline;
      await Promise.race([cleanup, new Promise(resolve => { deadline = window.setTimeout(resolve, 600); })]);
      window.clearTimeout(deadline);
    }
  }

  ui('friends-copy').addEventListener('click', async () => {
    if (!ownCode.value) return;
    try {
      await navigator.clipboard.writeText(ownCode.value);
      say(feedback, 'Código copiado.');
    } catch {
      ownCode.select();
      say(feedback, 'Selecione e copie o código.');
    }
  });

  ui('friends-add-form').addEventListener('submit', async event => {
    event.preventDefault();
    const current = session;
    const uid = recipientCode.value.trim();
    if (!current?.connected) return;
    if (!UID.test(uid) || uid === current.uid) {
      say(feedback, 'Use o código de outra conta.', true);
      return;
    }
    say(feedback, '');
    const find = ui('friends-find');
    find.disabled = true;
    try {
      const profile = (await get(path('profiles/' + uid))).val();
      if (session !== current || !visible || recipientCode.value.trim() !== uid) return;
      if (!profile) {
        say(feedback, 'Código não encontrado. Peça para a pessoa entrar na plataforma e conferir o código.', true);
        return;
      }
      const pair = pairId(current.uid, uid);
      if (relationships(current).has(pair)) {
        say(feedback, 'Já existe uma amizade ou um pedido entre essas contas.');
        return;
      }
      const send = action('Enviar pedido', 'friends-button primary', async () => {
        send.disabled = true;
        const [first, second] = pair.split(':');
        try {
          await set(path('friendships/' + pair), { first, second, from: current.uid, to: uid, state: 'pending' });
          if (session !== current || !visible) return;
          lookup.hidden = true;
          lookup.replaceChildren();
          recipientCode.value = '';
          say(feedback, 'Pedido enviado.');
        } catch {
          if (session === current && visible) say(feedback, 'O pedido não foi enviado. Confira se já existe na lista.', true);
        } finally {
          send.disabled = false;
          if (session === current && visible) updateControls(current);
        }
      });
      lookup.replaceChildren(node('strong', '', profile.name), send);
      lookup.hidden = false;
      send.focus();
    } catch {
      if (session === current) say(feedback, 'Não foi possível buscar esse código.', true);
    } finally {
      if (session === current && visible) updateControls(current);
    }
  });

  recipientCode.addEventListener('input', () => {
    lookup.hidden = true;
    lookup.replaceChildren();
    if (session) updateControls(session);
  });

  text.addEventListener('input', () => { if (session) updateControls(session); });
  ui('friends-composer').addEventListener('submit', async event => {
    event.preventDefault();
    const current = session;
    const value = text.value.trim();
    if (!current?.active || !current.connected || current.sending || !value || value.length > 1000) return;
    const peer = current.active;
    current.sending = true;
    updateControls(current);
    say(chatStatus, '');
    try {
      await set(push(path('messages/' + pairId(current.uid, peer))), {
        from: current.uid, text: value, sentAt: serverTimestamp()
      });
      if (session === current && current.active === peer && text.value.trim() === value) text.value = '';
    } catch {
      if (session === current && current.active === peer) say(chatStatus, 'Não foi possível enviar. Seu texto continua no campo.', true);
    } finally {
      current.sending = false;
      if (session === current) updateControls(current);
    }
  });

  ui('friends-remove').addEventListener('click', async () => {
    const current = session;
    if (!current?.active || !current.connected) return;
    const uid = current.active;
    if (window.confirm('Remover ' + labelFor(current, uid) + ' da lista de amigos?')) await changeRequest(current, uid, 'remove');
  });

  return {
    start,
    stop,
    updateName,
    show(peer) {
      visible = true;
      if (!session) return;
      reconcile(session);
      if (peer) openChat(session, peer);
      if (session.unavailable) say(feedback, 'A aba Amigos está indisponível no momento.', true);
      if (session.ready) watchRelationships(session);
    },
    hide() {
      if (visible && session) leave(session);
    }
  };
}
