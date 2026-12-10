(() => {
  const illustrationDescriptions = {
    abdome: 'Esquema de referência dos quadrantes abdominais em vista anterior.',
    pericardio: 'Esquema do coração envolvido pelo saco pericárdico.',
    'acesso-edema': 'Cateter periférico com uma área de edema destacada ao redor da inserção.',
    'ar-pleural': 'Corte esquemático com ar entre o pulmão parcialmente retraído e a parede do tórax.',
    'janela-fast': 'Corte de referência com uma lâmina de líquido entre fígado e rim.',
    selo: 'Coletor com a extremidade do tubo mergulhada na câmara de selo d’água.',
    acesso: 'Esquema de um cateter intravenoso periférico em um antebraço.',
    anatomia: 'Esquema de referência do corpo humano em vista anterior, sem escala.',
    cavidade: 'Esquema de referência do tórax, com pulmões, coração e diafragma.',
    dreno: 'Esquema de um dreno pleural conectado a um coletor abaixo do tórax.',
    equipamento: 'Esquema de um equipamento de monitorização à beira-leito.',
    ficha: 'Ilustração de uma ficha de avaliação clínica.',
    membro: 'Esquema de referência de um membro inferior e do local do exame distal.',
    pupilas: 'Comparação esquemática de duas pupilas com diâmetros diferentes, sem escala.',
    rede: 'Esquema de unidades assistenciais ligadas por conexões de referência.'
  };

  const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

  function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  function renderImage(visual) {
    const image = element('img', 'case-image');
    image.src = 'recursos-questoes/' + visual.image + '.png';
    image.alt = illustrationDescriptions[visual.image];
    image.width = 720;
    image.height = 280;
    image.loading = 'lazy';
    const findings = element('dl', 'case-findings');
    for (const [label, value] of visual.entries) {
      const row = element('div');
      row.append(element('dt', '', label), element('dd', '', value));
      findings.append(row);
    }
    const body = element('div', 'case-image-layout');
    body.append(image, findings);
    return body;
  }

  function renderObject(visual) {
    const body = element('div', 'case-controls');
    body.append(element('p', 'case-instruction', 'Abra os campos para consultar os dados do caso.'));
    for (const [label, value] of visual.entries) {
      const field = element('details', 'case-control');
      field.append(element('summary', '', label), element('p', '', value));
      body.append(field);
    }
    body.querySelector('details').open = true;
    return body;
  }

  const charts = new WeakMap();
  window.addEventListener('resize', () => {
    for (const canvas of document.querySelectorAll('.case-chart canvas')) {
      drawChart(canvas, charts.get(canvas));
    }
  });

  function renderChart(visual) {
    const body = element('div', 'case-chart');
    const canvas = element('canvas');
    // The full series is also available in the keyboard-accessible table below.
    canvas.setAttribute('aria-hidden', 'true');
    const details = element('details', 'case-chart-data');
    details.append(element('summary', '', 'Ver dados do gráfico'));
    const table = element('table');
    const head = table.createTHead().insertRow();
    for (const heading of ['Registro', 'Valor (' + visual.unit + ')']) {
      const cell = element('th', '', heading);
      cell.scope = 'col';
      head.append(cell);
    }
    const rows = table.createTBody();
    for (const [label, value] of visual.entries) {
      const row = rows.insertRow();
      const cell = element('th', '', label);
      cell.scope = 'row';
      row.append(cell, element('td', '', number.format(value)));
    }
    details.append(table);
    body.append(canvas, details);
    // Resolve the width only when the figure is visible, including in the gabarito.
    charts.set(canvas, visual);
    requestAnimationFrame(() => {
      if (canvas.isConnected) drawChart(canvas, visual);
    });
    return body;
  }

  function roundRange(minimum, maximum) {
    const span = maximum - minimum || Math.max(Math.abs(maximum) * 0.2, 1);
    const scale = 10 ** Math.floor(Math.log10(span / 3));
    const step = [1, 2, 2.5, 5, 10].map(factor => factor * scale)
      .find(value => value >= span / 3);
    const low = Math.floor(minimum / step) * step;
    const high = Math.max(low + step * 2, Math.ceil(maximum / step) * step);
    return { low, high, step };
  }

  function drawChart(canvas, { entries, unit, variant }) {
    const width = Math.round(canvas.clientWidth);
    if (!width) return;
    const height = 216;
    const ratio = window.devicePixelRatio || 1;
    const size = Math.round(width * ratio);
    if (canvas.width === size && canvas.height === Math.round(height * ratio)) return;
    canvas.width = size;
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    const values = entries.map(([, value]) => value);
    const bars = variant === 'bars';
    const minimum = bars ? Math.min(0, ...values) : Math.min(...values);
    const { low, high, step } = roundRange(minimum, Math.max(...values));
    const left = 52;
    const right = width - 26;
    const top = 40;
    const bottom = height - 39;
    const y = value => bottom - (value - low) * (bottom - top) / (high - low);
    const parsed = entries.map(([label]) => /^(\d+)\s*(s|min|h)$/.exec(label));
    const chronological = parsed.every(match => match && match[2] === parsed[0][2]) &&
      Number(parsed.at(-1)[1]) > Number(parsed[0][1]);
    const positions = chronological
      ? parsed.map(match => (Number(match[1]) - Number(parsed[0][1])) / (Number(parsed.at(-1)[1]) - Number(parsed[0][1])))
      : entries.map((_, i) => bars ? (i + 0.5) / entries.length : i / (entries.length - 1));
    const x = index => left + positions[index] * (right - left);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#544173';
    ctx.fillText(unit, 8, 17);
    ctx.textAlign = 'right';
    for (let tick = low; tick <= high + step / 10; tick += step) {
      ctx.strokeStyle = Math.abs(tick) < step / 10 ? '#9c88b7' : '#e1d7eb';
      ctx.beginPath();
      ctx.moveTo(left, y(tick));
      ctx.lineTo(right, y(tick));
      ctx.stroke();
      ctx.fillText(number.format(Math.abs(tick) < step / 10 ? 0 : tick), left - 7, y(tick) + 4);
    }
    ctx.strokeStyle = '#685395';
    ctx.fillStyle = '#685395';
    ctx.lineWidth = 2.5;
    if (bars) {
      const barWidth = Math.min(60, (right - left) / entries.length / 2);
      values.forEach((value, i) => ctx.fillRect(x(i) - barWidth / 2, Math.min(y(0), y(value)), barWidth, Math.abs(y(value) - y(0))));
    } else {
      ctx.beginPath();
      values.forEach((value, i) => {
        if (i === 0) ctx.moveTo(x(i), y(value));
        else ctx.lineTo(x(i), y(value));
      });
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    const stride = Math.ceil(entries.length / Math.max(2, Math.floor((right - left) / 54)));
    let lastLabel = -Infinity;
    entries.forEach(([label, value], i) => {
      if (!bars) {
        ctx.beginPath();
        ctx.arc(x(i), y(value), 4, 0, Math.PI * 2);
        ctx.fill();
      }
      if (entries.length <= 5 || width > 475) ctx.fillText(number.format(value), x(i), y(value) - 10);
      if ((i % stride === 0 || i === entries.length - 1) && x(i) - lastLabel >= 38) {
        const labelX = Math.max(31, Math.min(width - 39, x(i)));
        ctx.fillText(label, labelX, bottom + 22, 76);
        lastLabel = x(i);
      }
    });
  }

  window.createQuestionVisual = function createQuestionVisual(visual) {
    const figure = element('figure', 'case-visual case-visual--' + visual.type);
    const title = element('figcaption', '', visual.title);
    const body = { image: renderImage, graph: renderChart, object: renderObject }[visual.type](visual);
    figure.append(title, body);
    return figure;
  };
})();

function appendQuestionSource(container, question) {
  if (!question.link) return;
  const source = document.createElement('aside');
  source.className = 'case-source';
  const title = document.createElement('p');
  title.textContent = 'Adaptada de ' + question.source;
  source.append(title);
  const links = [['Caderno original', question.link], ['Gabarito oficial', question.linkGabarito]];
  for (const [label, url] of links) {
    if (!url) continue;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = label;
    source.append(link);
  }
  container.append(source);
}
