import { onValue, ref, runTransaction, update } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js';

const JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const AVATAR_LIMIT = 16000;
const renderState = new WeakMap();

function isAvatar(value) {
  return typeof value === 'string' && value.length <= AVATAR_LIMIT && JPEG.test(value);
}

export function paintSocialAvatar(element, name = '', source) {
  const avatar = isAvatar(source) ? source : '';
  const initials = name.trim().split(/\s+/).slice(0, 2)
    .map(word => [...word][0] || '').join('').toLocaleUpperCase('pt-BR') || '♡';
  const previous = renderState.get(element);
  if (previous?.avatar === avatar && previous?.initials === initials) return;
  const state = { avatar, initials };
  renderState.set(element, state);
  element.textContent = initials;
  if (!avatar) return;
  const image = document.createElement('img');
  image.alt = '';
  image.decoding = 'async';
  image.addEventListener('error', () => {
    if (renderState.get(element) === state) element.textContent = initials;
  }, { once: true });
  image.src = avatar;
  element.replaceChildren(image);
}

export function socialAvatar(name, source, className = '') {
  const element = document.createElement('span');
  element.className = ('social-avatar ' + className).trim();
  element.setAttribute('aria-hidden', 'true');
  paintSocialAvatar(element, name, source);
  return element;
}

async function thumbnail(source) {
  if (typeof source !== 'string' || !/^data:image\/(?:jpeg|png|webp);base64,/.test(source)) {
    throw new Error('Adicione uma foto de perfil antes de compartilhar.');
  }
  const blob = await (await fetch(source)).blob();
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, 96, 96);
    const side = Math.min(bitmap.width, bitmap.height);
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 96, 96);
    for (const quality of [0.82, 0.65, 0.45]) {
      const image = canvas.toDataURL('image/jpeg', quality);
      if (isAvatar(image)) return image;
    }
    throw new Error('Não foi possível gerar a versão reduzida da foto.');
  } finally {
    bitmap.close();
  }
}

export function createSocialPhoto({ db, ui, getPhoto }) {
  const box = ui('social-photo-settings');
  const control = ui('share-social-photo');
  const message = ui('social-photo-status');
  let enabled = false;
  let account = null;
  let subscription;
  let shared = false;
  let loaded = false;
  let pendingChoice = null;

  function render() {
    box.hidden = !enabled || !account;
    control.checked = pendingChoice ?? shared;
    control.disabled = pendingChoice !== null || !loaded || (!shared && !getPhoto());
  }

  function subscribe() {
    subscription?.();
    subscription = null;
    shared = false;
    loaded = false;
    render();
    if (!enabled || !account) return;
    const uid = account.uid;
    subscription = onValue(ref(db, 'social/profiles/' + uid + '/avatar'), snapshot => {
      if (account?.uid !== uid) return;
      shared = isAvatar(snapshot.val());
      loaded = true;
      render();
    }, () => {
      if (account?.uid === uid) message.textContent = 'Não foi possível consultar o compartilhamento.';
    });
  }

  control.addEventListener('change', async () => {
    if (!enabled || !account || !loaded || pendingChoice !== null) return;
    const { uid, displayName } = account;
    const publish = control.checked;
    const source = getPhoto();
    const target = ref(db, 'social/profiles/' + uid);
    pendingChoice = publish;
    render();
    message.textContent = '';
    try {
      if (publish) {
        const avatar = await thumbnail(source);
        if (account?.uid !== uid) return;
        const name = (displayName || '').trim().slice(0, 40) || 'Estudante';
        await runTransaction(target, profile => ({ ...(profile || { name }), avatar }));
      } else {
        await update(target, { avatar: null });
      }
      if (account?.uid === uid) message.textContent = publish ? 'Foto compartilhada.' : 'Foto oculta nos espaços sociais.';
    } catch {
      if (account?.uid === uid) message.textContent = 'Não foi possível alterar o compartilhamento. Tente novamente.';
    } finally {
      if (account?.uid === uid) {
        pendingChoice = null;
        render();
      }
    }
  });

  return {
    enable() {
      enabled = true;
      subscribe();
    },
    setUser(user) {
      account = user;
      pendingChoice = null;
      message.textContent = '';
      subscribe();
    },
    redraw: render,
    async refreshShared(uid, source) {
      if (!enabled || account?.uid !== uid || !shared) return;
      const avatar = await thumbnail(source);
      if (account?.uid !== uid) return;
      await runTransaction(ref(db, 'social/profiles/' + uid), profile => {
        if (!isAvatar(profile?.avatar)) return;
        return { ...profile, avatar };
      });
    }
  };
}
