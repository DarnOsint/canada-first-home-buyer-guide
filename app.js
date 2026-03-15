(function () {
    'use strict';

    /* ============================
       Constants & Data
    ============================ */

    const FHSA_ANNUAL = 8000;
    const FHSA_LIFETIME = 40000;
    const HBP_MAX = 60000;
    const HBTC_AMOUNT = 10000;
    const HBTC_RATE = 0.15;
    const HBTC_CREDIT = HBTC_AMOUNT * HBTC_RATE; // $1,500

    // CMHC insurance premium rates by LTV bracket
    // Down payment %  -> premium % of mortgage
    const CMHC_RATES = [
        { minDown: 0.05, maxDown: 0.0999, rate: 0.04 },
        { minDown: 0.10, maxDown: 0.1499, rate: 0.031 },
        { minDown: 0.15, maxDown: 0.1999, rate: 0.028 },
    ];

    // Rough combined federal + provincial marginal tax rates for FHSA deduction estimate
    const MARGINAL_TAX = {
        AB: 0.305, BC: 0.2206, MB: 0.2708, NB: 0.2946, NL: 0.2850,
        NS: 0.2879, NT: 0.2005, NU: 0.1900, ON: 0.2005, PE: 0.2880,
        QC: 0.2725, SK: 0.2600, YT: 0.2140,
    };

    /* ============================
       Land Transfer Tax functions
    ============================ */

    function calcOntarioLTT(price) {
        // Ontario marginal rates
        let tax = 0;
        const brackets = [
            { limit: 55000, rate: 0.005 },
            { limit: 250000, rate: 0.01 },
            { limit: 400000, rate: 0.015 },
            { limit: 2000000, rate: 0.02 },
            { limit: Infinity, rate: 0.025 },
        ];
        let prev = 0;
        for (const b of brackets) {
            if (price <= prev) break;
            const taxable = Math.min(price, b.limit) - prev;
            if (taxable > 0) tax += taxable * b.rate;
            prev = b.limit;
        }
        return tax;
    }

    function calcBCPropertyTransferTax(price) {
        let tax = 0;
        const brackets = [
            { limit: 200000, rate: 0.01 },
            { limit: 2000000, rate: 0.02 },
            { limit: 3000000, rate: 0.03 },
            { limit: Infinity, rate: 0.05 },
        ];
        let prev = 0;
        for (const b of brackets) {
            if (price <= prev) break;
            const taxable = Math.min(price, b.limit) - prev;
            if (taxable > 0) tax += taxable * b.rate;
            prev = b.limit;
        }
        return tax;
    }

    function calcQuebecWelcomeTax(price) {
        let tax = 0;
        const brackets = [
            { limit: 58900, rate: 0.005 },
            { limit: 294600, rate: 0.01 },
            { limit: 500000, rate: 0.015 },
            { limit: Infinity, rate: 0.02 },
        ];
        let prev = 0;
        for (const b of brackets) {
            if (price <= prev) break;
            const taxable = Math.min(price, b.limit) - prev;
            if (taxable > 0) tax += taxable * b.rate;
            prev = b.limit;
        }
        return tax;
    }

    function calcManitobaLTT(price) {
        let tax = 0;
        const brackets = [
            { limit: 30000, rate: 0 },
            { limit: 90000, rate: 0.005 },
            { limit: 150000, rate: 0.01 },
            { limit: 200000, rate: 0.015 },
            { limit: Infinity, rate: 0.02 },
        ];
        let prev = 0;
        for (const b of brackets) {
            if (price <= prev) break;
            const taxable = Math.min(price, b.limit) - prev;
            if (taxable > 0) tax += taxable * b.rate;
            prev = b.limit;
        }
        return tax;
    }

    function calcNBLTT(price) {
        return price * 0.01; // flat 1%
    }

    function calcNSLTT(price) {
        // Nova Scotia deed transfer tax ~1.5% (Halifax rate)
        return price * 0.015;
    }

    function calcPEILTT(price) {
        return price * 0.01; // 1% real property transfer tax
    }

    function calcNLLTT(price) {
        // Newfoundland registration fee schedule (simplified)
        if (price <= 500) return 100;
        return 100 + Math.ceil((price - 500) / 500) * 0.40;
    }

    /**
     * Returns { tax, rebate, note } for a given province and price.
     */
    function getLandTransferTax(province, price) {
        let tax = 0;
        let rebate = 0;
        let note = '';

        switch (province) {
            case 'ON':
                tax = calcOntarioLTT(price);
                rebate = Math.min(tax, 4000);
                note = 'Ontario first-time buyer rebate: up to $4,000 (full rebate on homes up to $368,333).';
                break;

            case 'BC':
                tax = calcBCPropertyTransferTax(price);
                if (price <= 500000) {
                    rebate = tax; // full exemption
                    note = 'BC first-time buyer full exemption for homes up to $500,000.';
                } else if (price < 525000) {
                    rebate = tax * ((525000 - price) / 25000);
                    note = 'BC partial exemption (home between $500K–$525K).';
                } else {
                    note = 'BC first-time buyer exemption not available for homes over $525,000.';
                }
                break;

            case 'QC':
                tax = calcQuebecWelcomeTax(price);
                note = 'Quebec welcome tax (droits de mutation). No first-time buyer rebate at the provincial level.';
                break;

            case 'MB':
                tax = calcManitobaLTT(price);
                note = 'Manitoba land transfer tax. No specific first-time buyer rebate.';
                break;

            case 'NB':
                tax = calcNBLTT(price);
                note = 'New Brunswick real property transfer tax (1%). No first-time buyer rebate.';
                break;

            case 'NS':
                tax = calcNSLTT(price);
                note = 'Nova Scotia deed transfer tax (~1.5%, varies by municipality). No provincial first-time buyer rebate.';
                break;

            case 'PE':
                tax = calcPEILTT(price);
                if (price <= 200000) {
                    rebate = tax;
                    note = 'PEI first-time buyer exemption for properties up to $200,000.';
                } else {
                    note = 'PEI real property transfer tax (1%). Exemption only for properties up to $200,000.';
                }
                break;

            case 'NL':
                tax = calcNLLTT(price);
                note = 'Newfoundland registration fee (minimal). No significant land transfer tax.';
                break;

            // AB, SK, NT, NU, YT — no land transfer tax
            case 'AB':
                note = 'Alberta does not charge a land transfer tax.';
                break;
            case 'SK':
                note = 'Saskatchewan does not charge a land transfer tax.';
                break;
            case 'NT':
            case 'NU':
            case 'YT':
                note = 'This territory does not charge a land transfer tax.';
                break;

            default:
                note = 'Province not recognized.';
        }

        return { tax, rebate, note };
    }

    /* ============================
       Core Calculations
    ============================ */

    function calcMinDownPayment(price) {
        if (price <= 500000) {
            return price * 0.05;
        } else if (price <= 1500000) {
            return 500000 * 0.05 + (price - 500000) * 0.10;
        } else {
            // Over $1.5M — 20% required (not insurable)
            return price * 0.20;
        }
    }

    function calcCMHC(price, downPayment) {
        const downPct = downPayment / price;
        if (downPct >= 0.20 || price > 1500000) {
            return { premium: 0, rate: 0 };
        }
        const mortgage = price - downPayment;
        for (const bracket of CMHC_RATES) {
            if (downPct >= bracket.minDown && downPct <= bracket.maxDown) {
                return { premium: Math.round(mortgage * bracket.rate), rate: bracket.rate };
            }
        }
        // Fallback (shouldn't reach here)
        return { premium: Math.round(mortgage * 0.04), rate: 0.04 };
    }

    /* ============================
       Formatting
    ============================ */

    function fmt(n) {
        return '$' + Math.round(n).toLocaleString('en-CA');
    }

    function pct(n) {
        return (n * 100).toFixed(2) + '%';
    }

    /* ============================
       Main Calculation
    ============================ */

    function calculate() {
        const province = document.getElementById('province').value;
        const price = parseFloat(document.getElementById('home-price').value) || 0;
        const income = parseFloat(document.getElementById('income').value) || 0;
        const savings = parseFloat(document.getElementById('savings').value) || 0;
        const fhsaYears = parseInt(document.getElementById('fhsa-years').value, 10) || 0;
        const rrspBalance = parseFloat(document.getElementById('rrsp-balance').value) || 0;

        if (!province || price <= 0) return;

        // Down payment
        const minDown = calcMinDownPayment(price);
        const effectiveDown = Math.min(savings, price);
        const downDiff = effectiveDown - minDown;

        document.getElementById('res-min-down').textContent = fmt(minDown);
        document.getElementById('res-savings').textContent = fmt(savings);
        const diffEl = document.getElementById('res-down-diff');
        if (downDiff >= 0) {
            diffEl.textContent = fmt(downDiff) + ' surplus';
            diffEl.style.color = 'var(--green)';
        } else {
            diffEl.textContent = fmt(Math.abs(downDiff)) + ' shortfall';
            diffEl.style.color = 'var(--red)';
        }

        // FHSA
        const fhsaRoom = Math.min(fhsaYears * FHSA_ANNUAL, FHSA_LIFETIME);
        const marginalRate = MARGINAL_TAX[province] || 0.25;
        const fhsaDeduction = fhsaRoom * marginalRate;

        document.getElementById('res-fhsa-room').textContent = fmt(fhsaRoom);
        document.getElementById('res-fhsa-deduction').textContent = fmt(fhsaDeduction);

        // HBP
        const hbpWithdrawal = Math.min(rrspBalance, HBP_MAX);
        const hbpRepay = hbpWithdrawal > 0 ? hbpWithdrawal / 15 : 0;

        document.getElementById('res-hbp').textContent = fmt(hbpWithdrawal);
        document.getElementById('res-hbp-repay').textContent = fmt(hbpRepay);

        // Tax Credit
        document.getElementById('res-tax-credit').textContent = fmt(HBTC_CREDIT);

        // Land Transfer Tax
        const ltt = getLandTransferTax(province, price);

        document.getElementById('res-ltt').textContent = fmt(ltt.tax);
        document.getElementById('res-ltt-rebate').textContent = fmt(ltt.rebate);
        document.getElementById('res-ltt-net').textContent = fmt(ltt.tax - ltt.rebate);
        document.getElementById('res-ltt-note').textContent = ltt.note;

        // CMHC
        const downPct = price > 0 ? effectiveDown / price : 0;
        const cmhc = calcCMHC(price, effectiveDown);

        document.getElementById('res-down-pct').textContent = pct(downPct);
        document.getElementById('res-cmhc').textContent = fmt(cmhc.premium);
        document.getElementById('res-cmhc-rate').textContent = cmhc.rate > 0 ? pct(cmhc.rate) : 'N/A (20%+ down)';

        // Summary
        const netLTT = Math.max(ltt.tax - ltt.rebate, 0);
        const totalUpfront = effectiveDown + netLTT; // CMHC is added to mortgage, not upfront cash
        const totalSavings = HBTC_CREDIT + ltt.rebate;

        document.getElementById('res-summary-down').textContent = fmt(effectiveDown);
        document.getElementById('res-summary-cmhc').textContent = cmhc.premium > 0 ? fmt(cmhc.premium) + ' (added to mortgage)' : fmt(0);
        document.getElementById('res-summary-ltt').textContent = fmt(netLTT);
        document.getElementById('res-summary-total').textContent = fmt(totalUpfront);
        document.getElementById('res-summary-savings').textContent = fmt(totalSavings);

        // Show results
        document.getElementById('results-section').classList.remove('hidden');
        document.getElementById('results-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    /* ============================
       Event Listeners
    ============================ */

    document.getElementById('calculator-form').addEventListener('submit', function (e) {
        e.preventDefault();
        calculate();
    });

    document.getElementById('btn-reset').addEventListener('click', function () {
        document.getElementById('calculator-form').reset();
        document.getElementById('results-section').classList.add('hidden');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });
})();
