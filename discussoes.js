import { paintSocialAvatar, socialAvatar } from './avatar-social.js?v=1';
import { get, limitToLast, onValue, push, query, ref, serverTimestamp, set, update } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js';

const HANDLE = /^[a-z0-9_]{3,20}$/;
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function element(tag, className, value) {
  const node = document.createElement(tag);
  node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

export function createDiscussions({ db, auth, updateAuthName, ui, themes }) {
  const topic = ui('discussion-theme');
  const posts = ui('discussion-list');
  const detail = ui('discussion-thread');
  const comments = ui('discussion-comments');
  const status = ui('discussion-status');
  const name = ui('edit-profile-name');
  const handle = ui('edit-profile-handle');
  const profileStatus = ui('edit-profile-status');
  const editProfile = ui('edit-profile-form');
  const threadForm = ui('discussion-create');
  const replyForm = ui('discussion-reply');
  const profiles = new Map();
  let enabled = false;
  let user = null;
  let profile = null;
  let profileStop;
  let topicsStop;
  let repliesStop;
  let visible = false;
  let editing = false;
  let selected = null;
  let threadData = new Map();
  let replyData = new Map();

  for (const [key, text] of [['geral', 'Geral'], ...Object.entries(themes)]) {
    topic.add(new Option(text, key));
  }

  function path(to) { return ref(db, 'social/' + to); }
  function alert(el, text, error = false) {
    el.textContent = text;
    el.classList.toggle('friends-error', error);
  }

  function loadNames(ids) {
    for (const id of new Set(ids)) {
      if (profiles.has(id)) continue;
      const cached = { name: 'Estudante', handle: '', stop: null };
      profiles.set(id, cached);
      cached.stop = onValue(path('profiles/' + id), snapshot => {
        if (profiles.get(id) !== cached) return;
        const value = snapshot.val() || {};
        Object.assign(cached, { name: value.name || 'Estudante', handle: value.handle || '', avatar: value.avatar });
        for (const label of posts.querySelectorAll('[data-author]')) fillAuthor(label);
        for (const label of detail.querySelectorAll('[data-author]')) fillAuthor(label);
      }, () => {});
    }
  }

  function syncNames() {
    const ids = new Set([...threadData.values(), ...replyData.values()].map(post => post.from));
    for (const [id, value] of profiles) {
      if (!ids.has(id)) {
        value.stop?.();
        profiles.delete(id);
      }
    }
    loadNames(ids);
  }

  function fillAuthor(node) {
    const identity = profiles.get(node.dataset.author);
    node.querySelector('[data-author-label]').textContent = identity?.handle ? identity.name + ' · @' + identity.handle : identity?.name || 'Estudante';
    paintSocialAvatar(node.querySelector('.social-avatar'), identity?.name, identity?.avatar);
  }

  function attribution(post) {
    const wrapper = element('div', 'discussion-meta');
    const person = element('span', 'discussion-author');
    person.dataset.author = post.from;
    const authorLabel = element('span', '');
    authorLabel.dataset.authorLabel = '';
    person.append(socialAvatar(''), authorLabel);
    fillAuthor(person);
    const time = element('time', '', date.format(post.at));
    time.dateTime = new Date(post.at).toISOString();
    wrapper.append(person, time);
    return wrapper;
  }

  function displayPosts() {
    posts.replaceChildren();
    ui('discussion-empty').hidden = threadData.size > 0;
    for (const [id, post] of [...threadData].reverse()) {
      const item = element('li', 'discussion-list-item');
      const open = element('button', 'discussion-link', post.title);
      open.type = 'button';
      open.addEventListener('click', () => openThread(id));
      const preview = element('p', 'discussion-preview', post.body);
      item.append(open, attribution(post), preview);
      posts.append(item);
    }
  }

  function closeThread() {
    selected = null;
    repliesStop?.();
    repliesStop = null;
    replyData.clear();
    detail.hidden = true;
    ui('discussion-feed').hidden = false;
    ui('discussion-reply-text').value = '';
    if (visible) syncNames();
  }

  function openThread(id) {
    const post = threadData.get(id);
    if (!post || selected === id) return;
    if (selected) closeThread();
    selected = id;
    ui('discussion-feed').hidden = true;
    detail.hidden = false;
    ui('discussion-thread-title').textContent = post.title;
    ui('discussion-thread-body').textContent = post.body;
    ui('discussion-thread-meta').replaceChildren(attribution(post));
    ui('discussion-thread-title').focus({preventScroll:true});
    detail.scrollIntoView({block:'start'});
    comments.replaceChildren();
    alert(status, '');
    repliesStop = onValue(query(path('discussionReplies/' + topic.value + '/' + id), limitToLast(100)), snapshot => {
      if (!visible || selected !== id) return;
      replyData = new Map(Object.entries(snapshot.val() || {}));
      syncNames();
      comments.replaceChildren(...[...replyData.values()].map(reply => {
        const item = element('li', 'discussion-reply');
        item.append(attribution(reply), element('p', 'discussion-text', reply.body));
        return item;
      }));
      ui('discussion-no-replies').hidden = replyData.size > 0;
    }, () => { if (visible && selected === id) alert(status, 'Não foi possível carregar as respostas.', true); });
  }

  function watchTopics() {
    topicsStop?.();
    closeThread();
    threadData.clear();
    syncNames();
    displayPosts();
    ui('discussion-empty').textContent = 'Carregando tópicos…';
    const group = topic.value;
    topicsStop = onValue(query(path('discussions/' + group), limitToLast(30)), snapshot => {
      if (!visible || group !== topic.value) return;
      threadData = new Map(Object.entries(snapshot.val() || {}));
      ui('discussion-empty').textContent = 'Ainda não há tópicos neste tema.';
      syncNames();
      displayPosts();
      if (selected && !threadData.has(selected)) closeThread();
    }, () => {
      if (visible && group === topic.value) {
        ui('discussion-empty').textContent = 'Não foi possível carregar este tema.';
      }
    });
  }

  function setProfileFields() {
    name.value = profile?.name || user?.displayName || '';
    handle.value = profile?.handle || '';
    editing = false;
  }

  function updatePosting() {
    const needsHandle = !profile?.handle;
    ui('discussion-needs-handle').hidden = !needsHandle;
    threadForm.hidden = needsHandle;
    replyForm.hidden = needsHandle;
  }

  function subscribeProfile() {
    profileStop?.();
    if (!user || !enabled) return;
    const uid = user.uid;
    profileStop = onValue(path('profiles/' + uid), snapshot => {
      if (uid !== user?.uid) return;
      profile = snapshot.val();
      if (!editing) setProfileFields();
      updatePosting();
    }, () => {});
  }

  topic.addEventListener('change', watchTopics);
  ui('discussion-back-thread').addEventListener('click', () => {
    closeThread();
    topic.focus();
  });
  name.addEventListener('input', () => { editing = true; });
  handle.addEventListener('input', () => { editing = true; });
  editProfile.addEventListener('submit', async event => {
    event.preventDefault();
    const account = auth.currentUser;
    if (!account || user?.uid !== account.uid) return;
    const displayName = name.value.trim();
    const username = handle.value.trim().replace(/^@/, '').toLowerCase();
    if (!displayName || displayName.length > 40) return;
    if (enabled && ((username && !HANDLE.test(username)) || (!username && profile?.handle))) {
      alert(profileStatus, 'Use de 3 a 20 caracteres no @: letras sem acento, números ou _.', true);
      return;
    }
    const save = ui('edit-profile-save');
    save.disabled = true;
    alert(profileStatus, '');
    let communitySaved = false;
    try {
      if (enabled) {
        const old = (await get(path('profiles/' + account.uid))).val()?.handle;
        if (old && !username) {
          alert(profileStatus, 'Seu perfil já tem um @. Informe o que deseja usar.', true);
          return;
        }
        const values = { ['profiles/' + account.uid + '/name']: displayName };
        if (username && username !== old) {
          values['profiles/' + account.uid + '/handle'] = username;
          values['handles/' + username] = account.uid;
          if (old) values['handles/' + old] = null;
        }
        await update(path(''), values);
        communitySaved = true;
      }
      await updateAuthName(account, displayName);
      if (user?.uid !== account.uid) return;
      user = auth.currentUser;
      ui('profilename').textContent = displayName;
      if (!enabled) setProfileFields();
      else {
        name.value = displayName;
        handle.value = username;
        editing = false;
      }
      alert(profileStatus, 'Perfil atualizado.');
    } catch {
      if (user?.uid !== account.uid) return;
      if (communitySaved) {
        ui('profilename').textContent = displayName;
        alert(profileStatus, 'O perfil da comunidade foi salvo. A atualização do nome na conta ainda não sincronizou.', true);
      } else if (enabled && username) {
        const owner = await get(path('handles/' + username)).then(s => s.val()).catch(() => null);
        if (user?.uid === account.uid) alert(profileStatus, owner && owner !== account.uid
          ? 'Esse @ já está em uso. Escolha outro.'
          : 'Não foi possível salvar. Confira o perfil e tente novamente.', true);
      } else {
        alert(profileStatus, 'Não foi possível salvar o nome. Tente novamente.', true);
      }
    } finally {
      save.disabled = false;
    }
  });

  async function publish(event, reply) {
    event.preventDefault();
    if (!user || !profile?.handle || !visible) return;
    const author = user.uid;
    const group = topic.value;
    const thread = selected;
    const field = ui(reply ? 'discussion-reply-text' : 'discussion-body');
    const titleField = ui('discussion-title');
    const body = field.value.trim();
    const title = titleField.value.trim();
    if (!body || body.length > 2000 || (reply ? !thread : !title || title.length > 100)) return;
    const submit = event.currentTarget.querySelector('button[type=submit]');
    submit.disabled = true;
    alert(status, '');
    const data = { from: author, body, at: serverTimestamp() };
    if (!reply) data.title = title;
    try {
      const destination = reply ? 'discussionReplies/' + group + '/' + thread : 'discussions/' + group;
      await set(push(path(destination)), data);
      if (user?.uid !== author || !visible || topic.value !== group || selected !== thread) return;
      if (field.value.trim() === body) field.value = '';
      if (!reply && titleField.value.trim() === title) titleField.value = '';
      alert(status, reply ? 'Resposta publicada.' : 'Tópico publicado.');
    } catch {
      if (user?.uid === author && visible) alert(status, 'Não foi possível publicar. Seu texto continua no campo.', true);
    } finally {
      submit.disabled = false;
    }
  }
  threadForm.addEventListener('submit', event => publish(event, false));
  replyForm.addEventListener('submit', event => publish(event, true));

  return {
    setEnabled() {
      enabled = true;
      ui('edit-profile-handle-row').hidden = false;
      subscribeProfile();
    },
    setUser(account) {
      profileStop?.();
      profileStop = null;
      user = account;
      profile = null;
      this.hide();
      setProfileFields();
      alert(profileStatus, '');
      subscribeProfile();
    },
    showProfile() {
      setProfileFields();
      alert(profileStatus, '');
      return profile?.name;
    },
    show() {
      if (!enabled || !user) return;
      visible = true;
      alert(status, '');
      updatePosting();
      watchTopics();
    },
    hide() {
      if (!visible) return;
      visible = false;
      topicsStop?.();
      topicsStop = null;
      closeThread();
      threadData.clear();
      syncNames();
      ui('discussion-title').value = '';
      ui('discussion-body').value = '';
    }
  };
}
