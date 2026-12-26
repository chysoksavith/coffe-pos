import { formatCentsKhr, formatCentsUsd } from '~/types/menu';
import type {
  BranchComparisonReport,
  SalesSummaryReport,
  TopProductsReport,
} from '~/types/report';

export interface ExportReportPdfOptions {
  brandName: string;
  title: string;
  branchLabel: string;
  exchangeRateKhr: number;
  locale: 'en' | 'km';
  summary: SalesSummaryReport;
  topProducts: TopProductsReport | null;
  branchComparison: BranchComparisonReport | null;
  labels: {
    reportPeriod: string;
    branch: string;
    generatedAt: string;
    netRevenue: string;
    completedOrders: string;
    averageTicket: string;
    discountsAndVoids: string;
    paymentMixTitle: string;
    method: string;
    transactions: string;
    revenue: string;
    share: string;
    branchComparisonTitle: string;
    orders: string;
    avgTicket: string;
    voids: string;
    topProductsTitle: string;
    topCategoriesTitle: string;
    product: string;
    category: string;
    qtySold: string;
    noData: string;
  };
}

/** Escapes HTML special characters for safe interpolation inside print templates. */
function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Opens a styled A4 print dialog to save the multi-branch sales report as a clean PDF. */
export function exportSalesReportPdf(opts: ExportReportPdfOptions): void {
  const { summary, topProducts, branchComparison, labels, locale } = opts;
  const pickName = (en: string, km: string | null) =>
    locale === 'km' && km ? km : en;

  const generatedAt = new Date().toLocaleString(
    locale === 'km' ? 'km-KH' : 'en-US',
    { dateStyle: 'medium', timeStyle: 'short' },
  );

  const paymentRowsHtml = summary.paymentBreakdown
    .map(
      (p) => `
      <tr>
        <td><strong>${escapeHtml(p.method)}</strong></td>
        <td class="num">${p.count}</td>
        <td class="num">${escapeHtml(formatCentsUsd(p.amountCents))}</td>
        <td class="num">${p.percentage}%</td>
      </tr>`,
    )
    .join('');

  const branchSectionHtml =
    branchComparison && branchComparison.branches.length > 0
      ? `
      <section class="section">
        <h2>${escapeHtml(labels.branchComparisonTitle)}</h2>
        <table>
          <thead>
            <tr>
              <th>${escapeHtml(labels.branch)}</th>
              <th class="num">${escapeHtml(labels.orders)}</th>
              <th class="num">${escapeHtml(labels.revenue)}</th>
              <th class="num">${escapeHtml(labels.avgTicket)}</th>
              <th class="num">${escapeHtml(labels.voids)}</th>
              <th class="num">${escapeHtml(labels.share)}</th>
            </tr>
          </thead>
          <tbody>
            ${branchComparison.branches
              .map(
                (b) => `
              <tr>
                <td><span class="badge">${escapeHtml(b.branchCode)}</span> ${escapeHtml(b.branchName)}</td>
                <td class="num">${b.orderCount}</td>
                <td class="num"><strong>${escapeHtml(formatCentsUsd(b.revenueCents))}</strong><div class="sub">${escapeHtml(formatCentsKhr(b.revenueCents, b.exchangeRateKhr))}</div></td>
                <td class="num">${escapeHtml(formatCentsUsd(b.averageTicketCents))}</td>
                <td class="num">${b.voidedCount} / ${b.refundedCount}</td>
                <td class="num">${b.revenueSharePct}%</td>
              </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </section>`
      : '';

  const productsRowsHtml =
    topProducts && topProducts.products.length > 0
      ? topProducts.products
          .map(
            (item, idx) => `
        <tr>
          <td class="num">${idx + 1}</td>
          <td><strong>${escapeHtml(pickName(item.productNameEn, item.productNameKm))}</strong><div class="sub">${escapeHtml(item.sku)}</div></td>
          <td>${escapeHtml(pickName(item.categoryNameEn, item.categoryNameKm))}</td>
          <td class="num">${item.quantity}</td>
          <td class="num"><strong>${escapeHtml(formatCentsUsd(item.revenueCents))}</strong></td>
        </tr>`,
          )
          .join('')
      : `<tr><td colspan="5" class="empty">${escapeHtml(labels.noData)}</td></tr>`;

  const categoriesRowsHtml =
    topProducts && topProducts.categories.length > 0
      ? topProducts.categories
          .map(
            (cat, idx) => `
        <tr>
          <td class="num">${idx + 1}</td>
          <td><strong>${escapeHtml(pickName(cat.nameEn, cat.nameKm))}</strong></td>
          <td class="num">${cat.quantity}</td>
          <td class="num"><strong>${escapeHtml(formatCentsUsd(cat.revenueCents))}</strong></td>
        </tr>`,
          )
          .join('')
      : `<tr><td colspan="4" class="empty">${escapeHtml(labels.noData)}</td></tr>`;

  const html = `<!doctype html>
<html lang="${locale}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(opts.brandName)} — ${escapeHtml(opts.title)} (${escapeHtml(summary.range.startDate)} to ${escapeHtml(summary.range.endDate)})</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      color: #1c1917;
      background: #ffffff;
      font-family: ${locale === 'km' ? "'Kantumruy Pro', " : ''}-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 11px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #7c5338;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .brand { font-size: 18px; font-weight: 800; color: #7c5338; letter-spacing: -0.02em; }
    .title { font-size: 13px; font-weight: 700; color: #292524; margin-top: 2px; }
    .meta { text-align: right; font-size: 10px; color: #57534e; }
    .meta div { margin-bottom: 2px; }
    .kpis {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 16px;
    }
    .kpi {
      border: 1px solid #e7e5e4;
      border-radius: 10px;
      padding: 10px 12px;
      background: #fafaf9;
    }
    .kpi-label { font-size: 9.5px; color: #78716c; text-transform: uppercase; letter-spacing: 0.03em; font-weight: 600; }
    .kpi-value { font-size: 16px; font-weight: 800; color: #1c1917; margin-top: 3px; font-variant-numeric: tabular-nums; }
    .kpi-sub { font-size: 9.5px; color: #78716c; margin-top: 2px; }
    .section { margin-bottom: 16px; break-inside: avoid; }
    h2 {
      font-size: 12px;
      font-weight: 700;
      color: #292524;
      margin: 0 0 6px;
      padding-bottom: 4px;
      border-bottom: 1px solid #e7e5e4;
    }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th, td { padding: 6px 8px; border-bottom: 1px solid #f0eeec; text-align: left; vertical-align: top; }
    th { background: #f5f5f4; color: #57534e; font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.03em; font-weight: 700; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .sub { font-size: 9.5px; color: #78716c; }
    .badge {
      display: inline-block;
      padding: 1px 5px;
      border-radius: 4px;
      background: #f5f5f4;
      border: 1px solid #e7e5e4;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 9.5px;
      margin-right: 4px;
    }
    .grid-2 { display: grid; grid-template-columns: 1.5fr 1fr; gap: 14px; }
    .empty { text-align: center; color: #78716c; padding: 14px; }
  </style>
</head>
<body>
  <header class="header">
    <div>
      <div class="brand">${escapeHtml(opts.brandName)}</div>
      <div class="title">${escapeHtml(opts.title)}</div>
    </div>
    <div class="meta">
      <div><strong>${escapeHtml(labels.reportPeriod)}:</strong> ${escapeHtml(summary.range.startDate)} — ${escapeHtml(summary.range.endDate)} (${escapeHtml(summary.range.timezone)})</div>
      <div><strong>${escapeHtml(labels.branch)}:</strong> ${escapeHtml(opts.branchLabel)}</div>
      <div><strong>${escapeHtml(labels.generatedAt)}:</strong> ${escapeHtml(generatedAt)}</div>
    </div>
  </header>

  <section class="kpis">
    <div class="kpi">
      <div class="kpi-label">${escapeHtml(labels.netRevenue)}</div>
      <div class="kpi-value">${escapeHtml(formatCentsUsd(summary.kpis.revenueCents))}</div>
      <div class="kpi-sub">${escapeHtml(formatCentsKhr(summary.kpis.revenueCents, opts.exchangeRateKhr))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">${escapeHtml(labels.completedOrders)}</div>
      <div class="kpi-value">${summary.kpis.orderCount}</div>
      <div class="kpi-sub">Tax ${escapeHtml(formatCentsUsd(summary.kpis.taxCents))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">${escapeHtml(labels.averageTicket)}</div>
      <div class="kpi-value">${escapeHtml(formatCentsUsd(summary.kpis.averageTicketCents))}</div>
      <div class="kpi-sub">${escapeHtml(formatCentsKhr(summary.kpis.averageTicketCents, opts.exchangeRateKhr))}</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">${escapeHtml(labels.discountsAndVoids)}</div>
      <div class="kpi-value">${escapeHtml(formatCentsUsd(summary.kpis.voidedCents + summary.kpis.refundedCents))}</div>
      <div class="kpi-sub">${summary.kpis.voidedCount} voided · ${summary.kpis.refundedCount} refunded</div>
    </div>
  </section>

  <section class="section">
    <h2>${escapeHtml(labels.paymentMixTitle)}</h2>
    <table>
      <thead>
        <tr>
          <th>${escapeHtml(labels.method)}</th>
          <th class="num">${escapeHtml(labels.transactions)}</th>
          <th class="num">${escapeHtml(labels.revenue)}</th>
          <th class="num">${escapeHtml(labels.share)}</th>
        </tr>
      </thead>
      <tbody>${paymentRowsHtml}</tbody>
    </table>
  </section>

  ${branchSectionHtml}

  <div class="grid-2">
    <section class="section">
      <h2>${escapeHtml(labels.topProductsTitle)}</h2>
      <table>
        <thead>
          <tr>
            <th class="num">#</th>
            <th>${escapeHtml(labels.product)}</th>
            <th>${escapeHtml(labels.category)}</th>
            <th class="num">${escapeHtml(labels.qtySold)}</th>
            <th class="num">${escapeHtml(labels.revenue)}</th>
          </tr>
        </thead>
        <tbody>${productsRowsHtml}</tbody>
      </table>
    </section>

    <section class="section">
      <h2>${escapeHtml(labels.topCategoriesTitle)}</h2>
      <table>
        <thead>
          <tr>
            <th class="num">#</th>
            <th>${escapeHtml(labels.category)}</th>
            <th class="num">${escapeHtml(labels.qtySold)}</th>
            <th class="num">${escapeHtml(labels.revenue)}</th>
          </tr>
        </thead>
        <tbody>${categoriesRowsHtml}</tbody>
      </table>
    </section>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument ?? iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    window.setTimeout(() => iframe.remove(), 500);
  };

  iframe.contentWindow.addEventListener('afterprint', cleanup, { once: true });
  window.setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
  }, 150);
}
