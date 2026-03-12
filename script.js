const monthYearElement = document.getElementById('month-year');
const fullDateElement = document.getElementById('full-date');
const gridContainer = document.getElementById('calendar-grid-container');
const yearPicker = document.getElementById('year-picker');
const prevBtn = document.getElementById('prev-btn');
const nextBtn = document.getElementById('next-btn');
const todayBtn = document.getElementById('today-btn');
const clockTime = document.getElementById('clock-time');
const clockDate = document.getElementById('clock-date');
const eventList = document.getElementById('event-list');
const eventInput = document.getElementById('event-input');
const eventTimeInput = document.getElementById('event-time');
const addEventBtn = document.getElementById('add-event-btn');

// Tool Elements
const tsToggle = document.getElementById('time-signal-toggle');
const tsSettingsBtn = document.getElementById('ts-settings-btn');
const tsSettings = document.getElementById('ts-settings');
const tsFreq = document.getElementById('ts-freq');
const tsFreqVal = document.getElementById('ts-freq-val');
const tsDuration = document.getElementById('ts-duration');
const tsDurationVal = document.getElementById('ts-duration-val');
const tsTestBtn = document.getElementById('ts-test-btn');
const tsAddTimeBtn = document.getElementById('ts-add-time-btn');
const tsNewTimeInput = document.getElementById('ts-new-time');
const tsTimeList = document.getElementById('ts-time-list');
const notifBtn = document.getElementById('notif-btn');

const timerTime = document.getElementById('timer-time');
const timerMinInput = document.getElementById('timer-min-input');
const timerSecInput = document.getElementById('timer-sec-input');
const timerStartBtn = document.getElementById('timer-start-btn');
const timerResetBtn = document.getElementById('timer-reset-btn');

const swTime = document.getElementById('stopwatch-time');
const swStartBtn = document.getElementById('sw-start-btn');
const swResetBtn = document.getElementById('sw-reset-btn');

const viewBtns = document.querySelectorAll('.view-btn');
const tabBtns = document.querySelectorAll('.tab-btn');
const toolContents = document.querySelectorAll('.tool-content');

// State
let currentDate = new Date(); // Focus date (first month shown)
const today = new Date();
let selectedDate = new Date();
let currentViewMonths = 1;
let showingYearPicker = false;
let lastSignalTimeStr = '';

// Persistence
let events = JSON.parse(localStorage.getItem('calendar-events')) || {};
let tsEnabled = localStorage.getItem('ts-enabled') === 'true';
let tsConfig = JSON.parse(localStorage.getItem('ts-config')) || { freq: 880, duration: 0.5 };
let tsCustomTimes = JSON.parse(localStorage.getItem('ts-custom-times')) || [];

// Timer State
let timerInterval = null;
let timerTargetTime = null; // Use target time for accuracy and site-unfocus handling
let timerRemainingMs = 0;
let timerPaused = true;

// Stopwatch State
let swRunning = localStorage.getItem('sw-running') === 'true';
let swStartTime = localStorage.getItem('sw-start-time') ? parseInt(localStorage.getItem('sw-start-time')) : null;
let swBaseTime = localStorage.getItem('sw-base-time') ? parseInt(localStorage.getItem('sw-base-time')) : 0;

// Audio Context
let audioCtx = null;

const monthsJP = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'];
const weekdaysJP = ['日', '月', '火', '水', '木', '金', '土'];

// --- Audio & Notif ---
function playSignal() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(tsConfig.freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + tsConfig.duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + tsConfig.duration);
}

function sendNotification(title, body) {
    if (Notification.permission === 'granted') new Notification(title, { body });
}

notifBtn.onclick = () => Notification.requestPermission();

// --- Main Loop (60fps target) ---
function mainLoop() {
    const now = new Date();

    // Clock Update
    const h = String(now.getHours()).padStart(2, '0');
    const m = String(now.getMinutes()).padStart(2, '0');
    const s = String(now.getSeconds()).padStart(2, '0');
    const timeStr = `${h}:${m}:${s}`;
    const hhmm = `${h}:${m}`;

    if (clockTime.textContent !== timeStr) {
        clockTime.textContent = timeStr;
        clockDate.textContent = now.toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });

        // Time Signal
        if (tsEnabled && s === '00' && lastSignalTimeStr !== hhmm) {
            if (m === '00' || tsCustomTimes.includes(hhmm)) {
                playSignal();
                sendNotification('時報', hhmm);
                lastSignalTimeStr = hhmm;
            }
        }
    }

    // Timer Update
    if (!timerPaused && timerTargetTime) {
        let diff = timerTargetTime - Date.now();
        if (diff <= 0) {
            diff = 0;
            timerPaused = true;
            timerTargetTime = null;
            timerStartBtn.textContent = 'Start';
            playSignal(); // Reuse signal for end
            sendNotification('タイマー', '終了しました');
        }
        timerRemainingMs = diff;
        updateTimerDisplay();
    }

    // Stopwatch Update
    if (swRunning) {
        const elapsed = Date.now() - swStartTime + swBaseTime;
        swTime.textContent = formatMS(elapsed);
    }

    requestAnimationFrame(mainLoop);
}

// --- Formatting ---
function formatMS(ms) {
    const totalS = Math.floor(ms / 1000);
    const mm = String(Math.floor(totalS / 60)).padStart(2, '0');
    const ss = String(totalS % 60).padStart(2, '0');
    const cc = String(Math.floor((ms % 1000) / 10)).padStart(2, '0');
    return `${mm}:${ss}.${cc}`;
}

function updateTimerDisplay() {
    //切り捨て (Floor seconds)
    const totalS = Math.floor(timerRemainingMs / 1000);
    const mm = String(Math.floor(totalS / 60)).padStart(2, '0');
    const ss = String(totalS % 60).padStart(2, '0');
    timerTime.textContent = `${mm}:${ss}`;
}

// --- Calendar Core ---
function renderView() {
    gridContainer.className = `calendar-view-${currentViewMonths}`;
    gridContainer.innerHTML = '';

    const startYear = currentDate.getFullYear();
    const startMonth = currentDate.getMonth();

    for (let i = 0; i < currentViewMonths; i++) {
        const date = new Date(startYear, startMonth + i, 1);
        renderMonth(date.getFullYear(), date.getMonth());
    }

    monthYearElement.textContent = currentViewMonths === 1
        ? `${startYear}年 ${monthsJP[startMonth]}`
        : `${startYear}年`;
}

function renderMonth(year, month) {
    const monthDiv = document.createElement('div');
    monthDiv.className = 'month-unit';

    const name = document.createElement('div');
    name.className = 'month-name';
    name.textContent = `${year}年 ${monthsJP[month]}`;
    monthDiv.appendChild(name);

    const weekdaysDiv = document.createElement('div');
    weekdaysDiv.className = 'weekdays';
    weekdaysJP.forEach(day => {
        const d = document.createElement('div');
        d.textContent = day;
        weekdaysDiv.appendChild(d);
    });
    monthDiv.appendChild(weekdaysDiv);

    const daysDiv = document.createElement('div');
    daysDiv.className = 'days';

    const firstDay = new Date(year, month, 1).getDay();
    const lastDay = new Date(year, month + 1, 0).getDate();
    const prevLast = new Date(year, month, 0).getDate();

    // Prev Month Days
    for (let x = firstDay; x > 0; x--) {
        const d = document.createElement('div');
        d.className = 'day not-current';
        d.textContent = prevLast - x + 1;
        daysDiv.appendChild(d);
    }

    // Current Month Days
    for (let i = 1; i <= lastDay; i++) {
        const d = document.createElement('div');
        d.className = 'day';
        const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;

        if (i === today.getDate() && month === today.getMonth() && year === today.getFullYear()) d.classList.add('today');
        if (i === selectedDate.getDate() && month === selectedDate.getMonth() && year === selectedDate.getFullYear()) d.classList.add('selected');
        if (events[dateKey]) d.classList.add('has-event');

        d.textContent = i;
        d.onclick = () => {
            selectedDate = new Date(year, month, i);
            document.querySelectorAll('.day').forEach(el => el.classList.remove('selected'));
            d.classList.add('selected');
            renderEvents();
        };
        daysDiv.appendChild(d);
    }

    // Next Month Days
    const lastDayIdx = new Date(year, month, lastDay).getDay();
    for (let j = 1; j <= (7 - lastDayIdx - 1); j++) {
        const d = document.createElement('div');
        d.className = 'day not-current';
        d.textContent = j;
        daysDiv.appendChild(d);
    }

    monthDiv.appendChild(daysDiv);
    gridContainer.appendChild(monthDiv);
}

function renderEvents() {
    const key = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`;
    const dayEvents = events[key] || [];
    dayEvents.sort((a, b) => a.time.localeCompare(b.time));

    eventList.innerHTML = '';
    if (dayEvents.length === 0) {
        eventList.innerHTML = '<div class="no-events"><p>予定はありません</p></div>';
    } else {
        dayEvents.forEach((evt, idx) => {
            const div = document.createElement('div');
            div.className = 'event-item';
            div.innerHTML = `<div class="event-content"><span class="event-time">${evt.time}</span><span>${evt.text}</span></div><button class="delete-event">&times;</button>`;
            div.querySelector('.delete-event').onclick = () => {
                events[key].splice(idx, 1);
                if (!events[key].length) delete events[key];
                localStorage.setItem('calendar-events', JSON.stringify(events));
                renderEvents();
                renderView();
            };
            eventList.appendChild(div);
        });
    }
    document.querySelector('.events-section h3').textContent = `${selectedDate.getMonth() + 1}/${selectedDate.getDate()}の予定`;
}

// --- Controls ---
prevBtn.onclick = () => {
    if (currentViewMonths === 1) currentDate.setMonth(currentDate.getMonth() - 1);
    else if (currentViewMonths === 4) currentDate.setMonth(currentDate.getMonth() - 4);
    else currentDate.setFullYear(currentDate.getFullYear() - 1);
    renderView();
};

nextBtn.onclick = () => {
    if (currentViewMonths === 1) currentDate.setMonth(currentDate.getMonth() + 1);
    else if (currentViewMonths === 4) currentDate.setMonth(currentDate.getMonth() + 4);
    else currentDate.setFullYear(currentDate.getFullYear() + 1);
    renderView();
};

todayBtn.onclick = () => {
    showingYearPicker = !showingYearPicker;
    yearPicker.classList.toggle('hidden', !showingYearPicker);
    if (showingYearPicker) {
        yearPicker.innerHTML = '';
        const cy = new Date().getFullYear();
        for (let y = cy - 50; y <= cy + 50; y++) {
            const div = document.createElement('div');
            div.className = 'year-item' + (y === cy ? ' current-year' : '');
            div.textContent = y;
            div.onclick = () => { currentDate.setFullYear(y); showingYearPicker = false; yearPicker.classList.add('hidden'); renderView(); };
            yearPicker.appendChild(div);
        }
    }
};

todayBtn.ondblclick = () => {
    currentDate = new Date();
    selectedDate = new Date();
    renderView();
    renderEvents();
};

viewBtns.forEach(btn => {
    btn.onclick = () => {
        viewBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentViewMonths = parseInt(btn.dataset.view);
        renderView();
    };
});

// --- Timer logic ---
const updateTimerFromInputs = () => {
    if (timerPaused) {
        const mins = parseInt(timerMinInput.value || 0);
        const secs = parseInt(timerSecInput.value || 0);
        timerRemainingMs = (mins * 60 + secs) * 1000;
        updateTimerDisplay();
    }
};

timerMinInput.oninput = updateTimerFromInputs;
timerSecInput.oninput = updateTimerFromInputs;

timerStartBtn.onclick = () => {
    if (!timerPaused) { // Pause
        timerPaused = true;
        timerStartBtn.textContent = 'Start';
    } else { // Start/Resume
        if (timerRemainingMs <= 0) {
            const mins = parseInt(timerMinInput.value || 0);
            const secs = parseInt(timerSecInput.value || 0);
            timerRemainingMs = (mins * 60 + secs) * 1000;
        }
        if (timerRemainingMs <= 0) return;
        timerTargetTime = Date.now() + timerRemainingMs;
        timerPaused = false;
        timerStartBtn.textContent = 'Pause';
    }
};

timerResetBtn.onclick = () => {
    timerPaused = true;
    const mins = parseInt(timerMinInput.value || 0);
    const secs = parseInt(timerSecInput.value || 0);
    timerRemainingMs = (mins * 60 + secs) * 1000;
    timerTargetTime = null;
    timerStartBtn.textContent = 'Start';
    updateTimerDisplay();
};

// --- SW logic ---
swStartBtn.onclick = () => {
    if (swRunning) {
        swBaseTime += Date.now() - swStartTime;
        swRunning = false;
        localStorage.setItem('sw-running', 'false');
        localStorage.setItem('sw-base-time', swBaseTime.toString());
        swStartBtn.textContent = 'Start';
    } else {
        swStartTime = Date.now();
        swRunning = true;
        localStorage.setItem('sw-running', 'true');
        localStorage.setItem('sw-start-time', swStartTime.toString());
        swStartBtn.textContent = 'Stop';
    }
};

swResetBtn.onclick = () => {
    swRunning = false;
    swBaseTime = 0;
    localStorage.removeItem('sw-start-time');
    localStorage.setItem('sw-running', 'false');
    localStorage.setItem('sw-base-time', '0');
    swTime.textContent = '00:00.00';
    swStartBtn.textContent = 'Start';
};

// --- Ts Times ---
function renderTsTimes() {
    tsTimeList.innerHTML = '';
    tsCustomTimes.sort().forEach((t, i) => {
        const div = document.createElement('div');
        div.className = 'ts-time-tag';
        div.innerHTML = `${t} <span class="ts-remove-time">&times;</span>`;
        div.querySelector('.ts-remove-time').onclick = () => {
            tsCustomTimes.splice(i, 1);
            localStorage.setItem('ts-custom-times', JSON.stringify(tsCustomTimes));
            renderTsTimes();
        };
        tsTimeList.appendChild(div);
    });
}

tsAddTimeBtn.onclick = () => {
    const t = tsNewTimeInput.value;
    if (t && !tsCustomTimes.includes(t)) {
        tsCustomTimes.push(t);
        localStorage.setItem('ts-custom-times', JSON.stringify(tsCustomTimes));
        renderTsTimes();
    }
};

// --- Init Tabs ---
tabBtns.forEach(btn => {
    btn.onclick = () => {
        tabBtns.forEach(b => b.classList.remove('active'));
        toolContents.forEach(c => c.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById(`${btn.dataset.tab}-tab`).classList.add('active');
    };
});

addEventBtn.onclick = () => {
    const t = eventInput.value.trim();
    const tm = eventTimeInput.value;
    if (t && tm) {
        const key = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`;
        if (!events[key]) events[key] = [];
        events[key].push({ time: tm, text: t });
        localStorage.setItem('calendar-events', JSON.stringify(events));
        eventInput.value = '';
        renderEvents();
        renderView();
    }
};

// --- Settings ---
tsToggle.onchange = (e) => { tsEnabled = e.target.checked; localStorage.setItem('ts-enabled', tsEnabled); };
tsSettingsBtn.onclick = () => tsSettings.classList.toggle('hidden');
tsFreq.oninput = (e) => { tsConfig.freq = parseInt(e.target.value); tsFreqVal.textContent = e.target.value + 'Hz'; localStorage.setItem('ts-config', JSON.stringify(tsConfig)); };
tsDuration.oninput = (e) => { tsConfig.duration = parseFloat(e.target.value); tsDurationVal.textContent = e.target.value + 's'; localStorage.setItem('ts-config', JSON.stringify(tsConfig)); };
tsTestBtn.onclick = playSignal;

// --- Start ---
renderView();
renderEvents();
renderTsTimes();
timerRemainingMs = 180000;
updateTimerDisplay();
requestAnimationFrame(mainLoop);
