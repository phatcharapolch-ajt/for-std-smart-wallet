//===========
//1. การตั้งค่า (CONFIGURATION)
//===========
//นำ Web App URL จาก Google Apps Script มาใช้
const API_URL = 'https://script.google.com/macros/s/AKfycbyzqkoTxwVhIS5nEuhtAwkyFKFVkHhRn4SSmy0itVF_NCAcYfXX4jcsStxX_oulBnx0Ag/exec';

const CATEGORIES = {
  expense: ['อาหารและเครื่องดื่ม', 'เดินทาง', 'อุปกรณ์การเรียน', 'ช้อปปิ้ง', 'บันเทิง', 'อื่นๆ'],
  income: ['เงินค่าขนม', 'ทำงานพิเศษ', 'ทุนการศึกษา', 'ขายของออนไลน์', 'อื่นๆ']
};

const CHART_COLORS = [
  '#6366f1', //Indigo
  '#f43f5e', //Rose
  '#f59e0b', //Amber
  '#10b981', //Emerald
  '#06b6d4', //Cyan
  '#8b5cf6'  //Violet
];

//===========
//2. ข้อมูลสถานะของแอป (STATE)
//===========
let state = {
  transactions: [],
  goal: { name: 'เก็บเงินซื้อ iPad', target: 15000 }
};

let expenseChartInstance = null;
const isDemoMode = API_URL === 'YOUR_APPS_SCRIPT_WEB_APP_URL' || API_URL.trim() === '';

//ข้อมูลตัวอย่างสำหรับแสดงผลเมื่อยังไม่ได้ต่อ Google Sheets
const DEMO_DATA = {
  goal: { name: 'เก็บเงินซื้อ iPad', target: 15000 },
  transactions: [
    { date: '2026-11-25', type: 'income', category: 'เงินค่าขนม', title: 'เงินเดือนจากผู้ปกครอง', amount: 12000 },
    { date: '2026-11-26', type: 'income', category: 'ทำงานพิเศษ', title: 'รับทำกราฟิกโปสเตอร์', amount: 2500 },
    { date: '2026-11-27', type: 'expense', category: 'อาหารและเครื่องดื่ม', title: 'ข้าวกลางวัน + ชาเย็น', amount: 120 },
    { date: '2026-11-28', type: 'expense', category: 'อุปกรณ์การเรียน', title: 'ซื้อสมุดและปากกาไฮไลต์', amount: 350 },
    { date: '2026-11-29', type: 'expense', category: 'เดินทาง', title: 'ค่ารถโดยสารทั้งสัปดาห์', amount: 280 },
    { date: '2026-11-30', type: 'expense', category: 'ช้อปปิ้ง', title: 'เคสโทรศัพท์ใหม่', amount: 450 }
  ]
};

//===========
//3. เริ่มต้นการทำงาน (INITIALIZATION)
//===========
document.addEventListener('DOMContentLoaded', () => {
  lucide.createIcons();
  setTodayDate();
  updateCategoryOptions('expense');
  setupEventListeners();
  fetchData();
});

function setTodayDate() {
  document.getElementById('dateInput').value = new Date().toISOString().split('T')[0];
}

function showLoading(isLoading) {
  document.getElementById('loadingOverlay').classList.toggle('hidden', !isLoading);
}

//===========
//4. การเชื่อมต่อ GOOGLE SHEETS (API)
//===========
async function fetchData() {
  if (isDemoMode) {
    document.getElementById('modeBadge').classList.remove('hidden');
    state = JSON.parse(JSON.stringify(DEMO_DATA));
    renderAll();
    return;
  }

  showLoading(true);
  try {
    const response = await fetch(API_URL);
    const data = await response.json();
    if (data.status === 'success') {
      state.transactions = data.transactions;
      state.goal = data.goal;
      renderAll();
    } else {
      throw new Error(data.message);
    }
  } catch (error) {
    Swal.fire('เกิดข้อผิดพลาด', 'ไม่สามารถดึงข้อมูลจาก Google Sheets ได้', 'error');
    console.error(error);
  } finally {
    showLoading(false);
  }
}

async function sendToSheets(payload) {
  if (isDemoMode) {
    //จำลองการบันทึกในโหมด Demo
    if (payload.action === 'addTransaction') {
      state.transactions.push(payload);
    } else if (payload.action === 'updateGoal') {
      state.goal = { name: payload.name, target: Number(payload.target) };
    }
    renderAll();
    return true;
  }

  showLoading(true);
  try {
    //ใช้ text/plain เพื่อเลี่ยงปัญหา CORS Preflight ของ Google Apps Script
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (result.status === 'success') {
      await fetchData(); //ดึงข้อมูลล่าสุดมาอัปเดตหน้าจอ
      return true;
    }
    throw new Error(result.message);
  } catch (error) {
    Swal.fire('บันทึกไม่สำเร็จ', 'กรุณาตรวจสอบการตั้งค่า Apps Script', 'error');
    console.error(error);
    return false;
  } finally {
    showLoading(false);
  }
}

//===========
//5. การคำนวณและแสดงผลหน้าจอ (RENDER UI)
//===========
function renderAll() {
  const summary = calculateSummary();
  renderDashboardCards(summary);
  renderGoalProgress(summary.balance);
  renderDonutChart();
  renderTransactionList();
}

function calculateSummary() {
  let totalIncome = 0, totalExpense = 0;
  let incomeCount = 0, expenseCount = 0;

  state.transactions.forEach(item => {
    if (item.type === 'income') {
      totalIncome += item.amount;
      incomeCount++;
    } else {
      totalExpense += item.amount;
      expenseCount++;
    }
  });

  return {
    totalIncome,
    totalExpense,
    balance: totalIncome - totalExpense,
    incomeCount,
    expenseCount
  };
}

function renderDashboardCards({ totalIncome, totalExpense, balance, incomeCount, expenseCount }) {
  document.getElementById('balanceAmount').textContent = `฿${balance.toLocaleString()}`;
  document.getElementById('incomeAmount').textContent = `+฿${totalIncome.toLocaleString()}`;
  document.getElementById('expenseAmount').textContent = `-฿${totalExpense.toLocaleString()}`;
  document.getElementById('incomeCount').textContent = `${incomeCount} รายการ`;
  document.getElementById('expenseCount').textContent = `${expenseCount} รายการ`;
}

function renderGoalProgress(balance) {
  const saved = Math.max(0, balance);
  const target = state.goal.target || 1;
  const percent = Math.min(100, Math.round((saved / target) * 100));

  document.getElementById('goalName').textContent = state.goal.name;
  document.getElementById('goalPercentBadge').textContent = `${percent}%`;
  document.getElementById('goalDetail').textContent =
    `เก็บได้แล้ว ฿${saved.toLocaleString()} จากเป้าหมาย ฿${target.toLocaleString()}`;
  document.getElementById('goalProgressBar').style.width = `${percent}%`;
}

function renderDonutChart() {
  const expenseMap = {};
  state.transactions
    .filter(item => item.type === 'expense')
    .forEach(item => {
      expenseMap[item.category] = (expenseMap[item.category] || 0) + item.amount;
    });

  const labels = Object.keys(expenseMap);
  const values = Object.values(expenseMap);
  const canvas = document.getElementById('expenseChart');
  const emptyMsg = document.getElementById('emptyChartMsg');

  if (expenseChartInstance) {
    expenseChartInstance.destroy();
  }

  if (labels.length === 0) {
    canvas.classList.add('hidden');
    emptyMsg.classList.remove('hidden');
    return;
  }

  canvas.classList.remove('hidden');
  emptyMsg.classList.add('hidden');

  expenseChartInstance = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: CHART_COLORS,
        borderWidth: 2,
        borderColor: '#ffffff',
        hoverOffset: 8
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '68%',
      plugins: {
        legend: {
          position: 'right',
          labels: {
            font: { family: 'Prompt', size: 13 },
            padding: 16,
            usePointStyle: true
          }
        },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${ctx.label}: ฿${ctx.parsed.toLocaleString()}`
          }
        }
      }
    }
  });
}

function renderTransactionList() {
  const tbody = document.getElementById('transactionList');
  tbody.innerHTML = '';

  if (state.transactions.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="py-8 text-center text-slate-400">ยังไม่มีรายการบันทึก</td></tr>`;
    return;
  }

  //เรียงรายการล่าสุดขึ้นก่อน
  const sorted = [...state.transactions].reverse();

  sorted.forEach(item => {
    const isIncome = item.type === 'income';
    const amountClass = isIncome ? 'text-emerald-600' : 'text-rose-500';
    const sign = isIncome ? '+' : '-';

    const row = document.createElement('tr');
    row.className = 'hover:bg-slate-50 transition';
    row.innerHTML = `
      <td class="py-3.5 px-4 text-slate-500 whitespace-nowrap">${item.date}</td>
      <td class="py-3.5 px-4 font-medium text-slate-800">${escapeHtml(item.title)}</td>
      <td class="py-3.5 px-4">
        <span class="text-xs font-medium bg-slate-100 text-slate-600 px-2.5 py-1 rounded-full">
          ${escapeHtml(item.category)}
        </span>
      </td>
      <td class="py-3.5 px-4 text-right font-semibold ${amountClass} whitespace-nowrap">
        ${sign}฿${item.amount.toLocaleString()}
      </td>
    `;
    tbody.appendChild(row);
  });
}

//===========
//6. การจัดการเหตุการณ์ (EVENT LISTENERS)
//===========
function setupEventListeners() {
  //เปลี่ยนหมวดหมู่อัตโนมัติเมื่อสลับ รายรับ/รายจ่าย
  document.querySelectorAll('input[name="type"]').forEach(radio => {
    radio.addEventListener('change', (e) => updateCategoryOptions(e.target.value));
  });

  //ส่งฟอร์มเพิ่มรายการ
  document.getElementById('transactionForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      action: 'addTransaction',
      type: document.querySelector('input[name="type"]:checked').value,
      title: document.getElementById('titleInput').value.trim(),
      amount: Number(document.getElementById('amountInput').value),
      date: document.getElementById('dateInput').value,
      category: document.getElementById('categoryInput').value
    };

    const ok = await sendToSheets(payload);
    if (ok) {
      e.target.reset();
      setTodayDate();
      updateCategoryOptions('expense');
      Swal.fire({
        icon: 'success',
        title: 'บันทึกเรียบร้อย!',
        timer: 1400,
        showConfirmButton: false
      });
    }
  });

  //แก้ไขเป้าหมายการออมด้วย SweetAlert2
  document.getElementById('editGoalBtn').addEventListener('click', async () => {
    const { value: formValues } = await Swal.fire({
      title: 'ตั้งเป้าหมายการออม',
      html: `
        <input id="swalGoalName" class="swal2-input" placeholder="ชื่อเป้าหมาย" value="${escapeHtml(state.goal.name)}">
        <input id="swalGoalTarget" type="number" class="swal2-input" placeholder="จำนวนเงินเป้าหมาย (บาท)" value="${state.goal.target}">
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: 'บันทึก',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#4f46e5',
      preConfirm: () => {
        const name = document.getElementById('swalGoalName').value.trim();
        const target = Number(document.getElementById('swalGoalTarget').value);
        if (!name || target <= 0) {
          Swal.showValidationMessage('กรุณากรอกชื่อเป้าหมายและจำนวนเงินที่มากกว่า 0');
          return false;
        }
        return { name, target };
      }
    });

    if (formValues) {
      const ok = await sendToSheets({
        action: 'updateGoal',
        name: formValues.name,
        target: formValues.target
      });
      if (ok) {
        Swal.fire({ icon: 'success', title: 'อัปเดตเป้าหมายแล้ว!', timer: 1400, showConfirmButton: false });
      }
    }
  });

  //ปุ่มรีเฟรชข้อมูล
  document.getElementById('refreshBtn').addEventListener('click', fetchData);
}

function updateCategoryOptions(type) {
  const select = document.getElementById('categoryInput');
  select.innerHTML = CATEGORIES[type]
    .map(cat => `<option value="${cat}">${cat}</option>`)
    .join('');
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
