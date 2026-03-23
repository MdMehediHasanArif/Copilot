const form = document.getElementById('zakat-form');
const resultEl = document.getElementById('result');

function formatMoney(amount, currency) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currency.toUpperCase(),
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency.toUpperCase()}`;
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();

  const wealth = Number(form.wealth.value);
  const liabilities = Number(form.liabilities.value || 0);
  const nisab = Number(form.nisab.value);
  const currency = (form.currency.value || 'USD').trim();

  if (!Number.isFinite(wealth) || !Number.isFinite(liabilities) || !Number.isFinite(nisab) || !currency) {
    resultEl.textContent = 'Please enter valid values in all required fields.';
    return;
  }

  const netWealth = wealth - liabilities;

  if (netWealth <= 0) {
    resultEl.textContent = 'Your net wealth is zero or below. Zakat due: 0.';
    return;
  }

  if (netWealth < nisab) {
    resultEl.textContent = `Your net wealth (${formatMoney(netWealth, currency)}) is below nisab. Zakat due: 0.`;
    return;
  }

  const zakatDue = netWealth * 0.025;
  resultEl.innerHTML = `
    <strong>Net wealth:</strong> ${formatMoney(netWealth, currency)}<br>
    <strong>Zakat due (2.5%):</strong> ${formatMoney(zakatDue, currency)}
  `;
});
