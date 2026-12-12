const PREFERENCE = 'missao-final:lembrar-avisos';
export const NOTICE_PREFIX = 'missao-final:avisos-amigos:';

export function rememberNotices() {
  try {
    return localStorage.getItem(PREFERENCE) === 'sim';
  } catch {
    return false;
  }
}

export function clearNoticeMarkers() {
  for (let index = localStorage.length - 1; index >= 0; index -= 1) {
    const key = localStorage.key(index);
    if (key?.startsWith(NOTICE_PREFIX)) localStorage.removeItem(key);
  }
}

const choice = document.getElementById('remember-notices');
if (choice) {
  const status = document.getElementById('storage-status');
  choice.checked = rememberNotices();
  choice.disabled = false;
  choice.addEventListener('change', () => {
    try {
      if (choice.checked) {
        localStorage.setItem(PREFERENCE, 'sim');
      } else {
        localStorage.removeItem(PREFERENCE);
        clearNoticeMarkers();
      }
      status.textContent = choice.checked ? 'Opção salva neste navegador.' : 'Marcações de avisos apagadas neste navegador.';
    } catch {
      choice.checked = rememberNotices();
      status.textContent = 'Não foi possível salvar esta opção no navegador.';
    }
  });
}
