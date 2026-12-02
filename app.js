const models = {
  appeals: {
    label: 'Обращения и заявки', short: 'Обращения', module: 'Модуль обращений',
    detail: 'Заявки жителей и контроль исполнения', flow: 'Неисправность в доме',
    scenario: 'Обращение жителя', copy: 'Житель сообщает о неисправности освещения. Модуль создаёт заявку, назначает ответственного и показывает статус.'
  },
  vendors: {
    label: 'Подрядчики и работы', short: 'Работы', module: 'Модуль работ',
    detail: 'Задачи подрядчикам и этапы выполнения', flow: 'Ремонт общего имущества',
    scenario: 'Работа подрядчика', copy: 'ОСИ ставит учебную задачу подрядчику, фиксирует этапы и принимает результат без реальных документов.'
  },
  votes: {
    label: 'Опросы и решения', short: 'Опросы', module: 'Модуль опросов',
    detail: 'Информирование и учебная фиксация мнений', flow: 'Опрос собственников',
    scenario: 'Учебный опрос', copy: 'Модуль показывает вопрос и собирает демонстрационный результат. Это не юридически значимое голосование.'
  },
  services: {
    label: 'Каталог сервисов дома', short: 'Сервисы', module: 'Модуль сервисов',
    detail: 'Дополнительные услуги и статусы заказов', flow: 'Заказ услуги',
    scenario: 'Заказ услуги', copy: 'Житель выбирает учебную услугу, а модуль показывает согласование и статус без оплаты и поставщика.'
  }
};

const state = {
  selected: sessionStorage.getItem('osiPilotModel') || 'appeals',
  configured: sessionStorage.getItem('osiPilotConfigured') === '1',
  integrated: sessionStorage.getItem('osiPilotIntegrated') === '1',
  journal: JSON.parse(sessionStorage.getItem('osiPilotJournal') || '[]')
};
let integrationRunning = false;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function save() {
  sessionStorage.setItem('osiPilotModel', state.selected);
  sessionStorage.setItem('osiPilotConfigured', state.configured ? '1' : '0');
  sessionStorage.setItem('osiPilotIntegrated', state.integrated ? '1' : '0');
  sessionStorage.setItem('osiPilotJournal', JSON.stringify(state.journal));
}

function logEvent(event, result) {
  state.journal.unshift({ time: new Date().toLocaleTimeString('ru-RU', {hour:'2-digit', minute:'2-digit', second:'2-digit'}), event, result });
  state.journal = state.journal.slice(0, 30);
  save();
  renderJournal();
}

function showScreen(id, updateHash = true) {
  const valid = ['overview','models','constructor','integration','journal'];
  if (!valid.includes(id)) id = 'overview';
  $$('.screen').forEach(el => el.classList.toggle('active-screen', el.id === id));
  $$('.nav-link').forEach(el => el.classList.toggle('active', el.dataset.screen === id));
  if (updateHash) history.replaceState(null, '', `#${id}`);
  $('#main').focus({preventScroll:true});
  window.scrollTo({top:0, behavior:'smooth'});
}

function renderModel() {
  const model = models[state.selected];
  $$('.model-card').forEach(card => {
    const selected = card.dataset.model === state.selected;
    card.classList.toggle('selected', selected);
    $('.select-model', card).textContent = selected ? 'Выбрано' : 'Выбрать';
  });
  $('#chosen-label').textContent = model.label;
  $('#selected-module-name').textContent = model.module;
  $('#selected-module-detail').textContent = model.detail;
  $('#metric-active').textContent = model.short;
  $('#scenario-title').textContent = model.scenario;
  $('#scenario-copy').textContent = model.copy;
  $('#form-title').textContent = model.label;
  $('#module-name').value = model.module;
  $('#workflow').options[0].textContent = model.flow;
  $('#workflow').value = model.flow;
  updatePreview();
}

function chooseModel(key) {
  if (!models[key]) return;
  const changed = state.selected !== key;
  state.selected = key;
  if (changed) {
    state.configured = false;
    state.integrated = false;
    logEvent('Выбор модели', models[key].label);
  }
  save();
  renderModel();
  renderStatuses();
}

function updatePreview() {
  const features = $$('#module-form input[type="checkbox"]:checked').length;
  $('#preview-name').textContent = $('#module-name').value.trim() || 'Без названия';
  $('#preview-type').textContent = models[state.selected].label;
  $('#preview-flow').textContent = $('#workflow').value;
  $('#preview-sla').textContent = $('#sla').selectedOptions[0].textContent;
  $('#preview-features').textContent = `${features} выбрано`;
}

function renderStatuses() {
  const constructorStatus = $('#constructor-status');
  constructorStatus.textContent = state.configured ? 'Конфигурация сохранена' : 'Не настроен';
  constructorStatus.className = `status ${state.configured ? 'ready' : 'neutral'}`;
  const integrationStatus = $('#integration-status');
  integrationStatus.textContent = state.integrated ? 'Имитация завершена' : 'Не запускалось';
  integrationStatus.className = `status ${state.integrated ? 'ready' : 'neutral'}`;
  $('#run-integration').disabled = !state.configured;
  $('#integration-message').textContent = state.integrated
    ? 'Сценарий пройден: модуль условно подключён, тестовая заявка создана.'
    : state.configured ? 'Конфигурация готова. Можно запустить имитацию.' : 'Сначала сохраните конфигурацию модуля.';
  if (state.integrated) {
    $$('#pipeline > div').forEach(step => {
      step.className = 'done';
      $('small', step).textContent = 'готово';
    });
  }
}

function renderJournal() {
  const body = $('#journal-body');
  body.replaceChildren();
  state.journal.forEach(row => {
    const tr = document.createElement('tr');
    [row.time, row.event, row.result].forEach(value => {
      const td = document.createElement('td');
      td.textContent = value;
      tr.appendChild(td);
    });
    body.appendChild(tr);
  });
  $('#journal-empty').hidden = state.journal.length > 0;
}

async function runIntegration() {
  if (!state.configured || integrationRunning) return;
  integrationRunning = true;
  const button = $('#run-integration');
  button.disabled = true;
  state.integrated = false;
  const steps = $$('#pipeline > div');
  steps.forEach(step => { step.className = ''; $('small', step).textContent = 'ожидает'; });
  $('#integration-message').textContent = 'Выполняется локальная имитация. Сетевых запросов нет.';
  for (const step of steps) {
    step.className = 'running';
    $('small', step).textContent = 'проверка';
    await new Promise(resolve => setTimeout(resolve, 300));
    step.className = 'done';
    $('small', step).textContent = 'готово';
  }
  state.integrated = true;
  save();
  logEvent('Имитация интеграции', `${models[state.selected].label}: успешно`);
  renderStatuses();
  integrationRunning = false;
  button.disabled = false;
}

function resetPilot() {
  sessionStorage.removeItem('osiPilotModel');
  sessionStorage.removeItem('osiPilotConfigured');
  sessionStorage.removeItem('osiPilotIntegrated');
  sessionStorage.removeItem('osiPilotJournal');
  state.selected = 'appeals'; state.configured = false; state.integrated = false; state.journal = [];
  $$('#pipeline > div').forEach(step => { step.className=''; $('small', step).textContent='ожидает'; });
  renderModel(); renderStatuses(); renderJournal(); showScreen('overview');
}

$$('.nav-link').forEach(link => link.addEventListener('click', event => { event.preventDefault(); showScreen(link.dataset.screen); }));
$$('[data-go]').forEach(button => button.addEventListener('click', () => showScreen(button.dataset.go)));
$$('.model-card').forEach(card => {
  card.addEventListener('click', () => chooseModel(card.dataset.model));
  card.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); chooseModel(card.dataset.model); }
  });
});
$('#module-form').addEventListener('input', updatePreview);
$('#module-form').addEventListener('change', updatePreview);
$('#module-form').addEventListener('submit', event => {
  event.preventDefault();
  const name = $('#module-name').value.trim();
  const features = $$('#module-form input[type="checkbox"]:checked');
  const invalid = !name || features.length === 0;
  $('#form-error').hidden = !invalid;
  if (invalid) return;
  state.configured = true; state.integrated = false;
  save();
  logEvent('Сохранение конфигурации', `${name}; ${features.length} функций`);
  $('#selected-module-name').textContent = name;
  renderStatuses();
  showScreen('integration');
});
$('#run-integration').addEventListener('click', runIntegration);
$('#clear-journal').addEventListener('click', () => { state.journal=[]; save(); renderJournal(); });
$('#reset').addEventListener('click', resetPilot);
window.addEventListener('hashchange', () => showScreen(location.hash.slice(1), false));

renderModel();
renderStatuses();
renderJournal();
showScreen(location.hash.slice(1) || 'overview', false);
