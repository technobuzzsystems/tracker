function calculateAnnualTax({ totalGross, totalPT, total80C, total80D, total80CCD, totalHomeLoanInterest, totalOtherIncome, regime, total80E, total80G, total80TTA, total80TTB, total80U, total80DD, total80DDB, hraExemption }) {
    const standardDeduction = Math.min(75000, totalGross);
    
    // Limits
    let _80C = total80C || 0;
    let _80D = total80D || 0;
    let _80CCD = total80CCD || 0;
    
    let _80E = total80E || 0; // No limit
    let _80G = total80G || 0; // Handled before passing
    let _80TTA = Math.min(10000, total80TTA || 0);
    let _80TTB = Math.min(50000, total80TTB || 0);
    let _80U = total80U || 0;
    let _80DD = total80DD || 0;
    let _80DDB = total80DDB || 0;
    let _hraExemption = hraExemption || 0;

    if (_80C > 150000) _80C = 150000;
    // 80D max depends on family/parents. Assume caller limited it properly, but we can hard cap total 80D to 75000 (25k self + 50k senior parents)
    if (_80D > 75000) _80D = 75000;
    // 80CCD(1B) is max 50k
    if (_80CCD > 50000) _80CCD = 50000;
    
    // Home Loan: Caller limits to 2L if self-occupied

    const totalChapterVIA = _80C + _80D + _80CCD + _80E + _80G + _80TTA + _80TTB + _80U + _80DD + _80DDB;

    // Under New Regime, Chapter VI-A, Home Loan, HRA Exemption, and PT are NOT allowed.
    const finalChapterVIA = regime === 'old' ? totalChapterVIA : 0;
    const finalPT = regime === 'old' ? (totalPT || 0) : 0;
    const finalHomeLoanInterest = regime === 'old' ? (totalHomeLoanInterest || 0) : 0;
    const finalHRA = regime === 'old' ? _hraExemption : 0;
    const otherIncome = totalOtherIncome || 0;

    let finalTaxable = Math.max(0, totalGross + otherIncome - finalHRA - finalChapterVIA - finalHomeLoanInterest - standardDeduction - finalPT);

    // Calculate actual tax on total income based on basic slabs (FY 26-27 assumptions)
    let computedTax = 0;
    if (regime === 'old') {
        if (finalTaxable > 1000000) computedTax = 112500 + (finalTaxable - 1000000) * 0.3;
        else if (finalTaxable > 500000) computedTax = 12500 + (finalTaxable - 500000) * 0.2;
        else if (finalTaxable > 250000) computedTax = (finalTaxable - 250000) * 0.05;
        
        // Marginal Relief for Section 87A (rebate up to 5,00,000)
        if (finalTaxable > 500000) {
            const excessIncome = finalTaxable - 500000;
            if (computedTax > excessIncome) {
                computedTax = excessIncome;
            }
        }
    } else {
        // New Regime
        if (finalTaxable > 1500000) computedTax = 150000 + (finalTaxable - 1500000) * 0.3;
        else if (finalTaxable > 1200000) computedTax = 90000 + (finalTaxable - 1200000) * 0.2;
        else if (finalTaxable > 900000) computedTax = 45000 + (finalTaxable - 900000) * 0.15;
        else if (finalTaxable > 600000) computedTax = 15000 + (finalTaxable - 600000) * 0.1;
        else if (finalTaxable > 300000) computedTax = (finalTaxable - 300000) * 0.05;
        
        // Marginal Relief for Section 87A (rebate up to 7,00,000)
        if (finalTaxable > 700000) {
            const excessIncome = finalTaxable - 700000;
            if (computedTax > excessIncome) {
                computedTax = excessIncome;
            }
        }
    }

    let rebate87A = 0;
    // Section 87A rebate
    if (regime === 'old' && finalTaxable <= 500000) {
        rebate87A = computedTax;
        computedTax = 0;
    } else if (regime === 'new' && finalTaxable <= 700000) {
        rebate87A = computedTax;
        computedTax = 0;
    }
    
    const preCessTax = computedTax;
    let cess = 0;
    // Add 4% Health & Education Cess if tax > 0
    if (computedTax > 0) {
        cess = computedTax * 0.04;
        computedTax += cess;
    }
    
    // Section 288A and 288B rounding
    finalTaxable = Math.round(finalTaxable / 10) * 10;
    const finalNetTax = Math.round(computedTax / 10) * 10;

    return {
        totalGross,
        standardDeduction,
        finalChapterVIA,
        finalPT,
        finalHomeLoanInterest,
        hraExemption: finalHRA,
        finalTaxable,
        preCessTax,
        cess,
        rebate87A,
        netTaxPayable: finalNetTax,
        total80C: regime === 'old' ? _80C : 0,
        total80D: regime === 'old' ? _80D : 0,
        total80CCD: regime === 'old' ? _80CCD : 0,
        otherIncome: otherIncome
    };
}

module.exports = {
    calculateAnnualTax
};
