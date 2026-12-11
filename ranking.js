export const ALL_EXAMS = 'todos-os-simulados';

const byName = new Intl.Collator('pt-BR', { sensitivity: 'base' });

export function rankResults(groups, overall) {
  const byStudent = new Map();
  for (const { theme, scores } of groups) {
    for (const [uid, score] of Object.entries(scores || {})) {
      if (!score || !Number.isFinite(score.nota) || score.nota < 0 || score.nota > 100 ||
          !Number.isFinite(score.tempo) || score.tempo <= 0) continue;
      const row = {
        uid,
        theme,
        nota: score.nota,
        tempo: score.tempo,
        apelido: typeof score.apelido === 'string' && score.apelido.trim() ? score.apelido : 'Estudante'
      };
      const previous = byStudent.get(uid);
      if (!previous || row.nota > previous.nota) byStudent.set(uid, row);
    }
  }

  const rows = [...byStudent.values()].sort((a, b) =>
    b.nota - a.nota || (overall ? 0 : a.tempo - b.tempo) ||
    byName.compare(a.apelido, b.apelido) || a.uid.localeCompare(b.uid)
  );
  let place = 0;
  return rows.map((row, index) => {
    if (!overall || row.nota !== rows[index - 1]?.nota) place = index + 1;
    return { ...row, place };
  });
}
