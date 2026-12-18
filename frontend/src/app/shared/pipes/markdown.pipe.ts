import { Pipe, PipeTransform, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

@Pipe({
  name: 'markdown',
  standalone: true
})
export class MarkdownPipe implements PipeTransform {
  private readonly sanitizer = inject(DomSanitizer);

  transform(value: string | null | undefined): SafeHtml {
    if (!value) return '';

    const formatInlineMarkdown = (text: string): string => {
      if (!text) return '';
      return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`([^`]+)`/g, '<code class="chat-inline-code">$1</code>');
    };

    const isTableRow = (line: string): boolean => {
      const trimmed = line.trim();
      return trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 1;
    };

    const isSeparatorRow = (line: string): boolean => {
      const trimmed = line.trim();
      if (!isTableRow(trimmed)) return false;
      return /^\|[\s\-:|]+\|$/.test(trimmed);
    };

    const renderTable = (lines: string[]): string => {
      if (lines.length < 2 || !isSeparatorRow(lines[1])) {
        return lines.map(l => formatInlineMarkdown(l)).join('<br>');
      }

      const parseCells = (row: string): string[] => {
        const trimmed = row.trim();
        const content = trimmed.substring(1, trimmed.length - 1);
        return content.split('|').map(c => c.trim());
      };

      const headers = parseCells(lines[0]);
      const separators = parseCells(lines[1]);
      const alignments = separators.map(sep => {
        const s = sep.trim();
        if (s.startsWith(':') && s.endsWith(':')) return 'text-align: center;';
        if (s.endsWith(':')) return 'text-align: right;';
        if (s.startsWith(':')) return 'text-align: left;';
        return '';
      });

      const cleanText = (str: string): string => {
        return str.replace(/\*\*(.*?)\*\*/g, '$1').replace(/\*(.*?)\*/g, '$1').trim();
      };

      const headerHtml = headers.map((h, i) => {
        const align = alignments[i] ? ` style="${alignments[i]}"` : '';
        return `<th${align}>${formatInlineMarkdown(h)}</th>`;
      }).join('');

      const bodyRows = lines.slice(2).map(row => {
        if (!isTableRow(row)) return '';
        const cells = parseCells(row);
        const cellsHtml = cells.map((cell, i) => {
          const align = alignments[i] ? ` style="${alignments[i]}"` : '';
          return `<td${align}>${formatInlineMarkdown(cell)}</td>`;
        }).join('');
        return `<tr>${cellsHtml}</tr>`;
      }).filter(r => r.length > 0).join('');

      let cardsHtml = '';
      if (headers.length >= 3) {
        const cleanHeaders = headers.map(h => cleanText(h));
        const parsedDataRows = lines.slice(2).filter(r => isTableRow(r)).map(r => parseCells(r));

        if (/metric|field|parameter|item/i.test(cleanHeaders[0]) && cleanHeaders.length > 2) {
          const cards: string[] = [];
          for (let colIdx = 1; colIdx < cleanHeaders.length; colIdx++) {
            const empTitle = cleanHeaders[colIdx];
            const metrics: string[] = [];
            for (const rowCells of parsedDataRows) {
              if (rowCells.length > colIdx) {
                const label = cleanText(rowCells[0]);
                const val = formatInlineMarkdown(rowCells[colIdx]);
                if (label && val) {
                  metrics.push(`
                    <div class="card-metric-row">
                      <span class="metric-label-text">${formatInlineMarkdown(label)}</span>
                      <span class="metric-value-text">${val}</span>
                    </div>
                  `);
                }
              }
            }
            cards.push(`
              <div class="comparison-card">
                <div class="card-header-box">
                  <div class="card-emp-title">${formatInlineMarkdown(empTitle)}</div>
                </div>
                <div class="card-metrics-grid">
                  ${metrics.join('')}
                </div>
              </div>
            `);
          }
          cardsHtml = `<div class="chat-comparison-cards">${cards.join('')}</div>`;
        } else {
          const codeIdx = cleanHeaders.findIndex(h => /code|id/i.test(h));
          const nameIdx = cleanHeaders.findIndex(h => /name|employee/i.test(h));
          const deptIdx = cleanHeaders.findIndex(h => /department|dept/i.test(h));

          const cards: string[] = [];
          for (const rowCells of parsedDataRows) {
            if (rowCells.length === 0) continue;
            const empCode = codeIdx >= 0 && rowCells[codeIdx] ? cleanText(rowCells[codeIdx]) : '';
            const empName = nameIdx >= 0 && rowCells[nameIdx] ? cleanText(rowCells[nameIdx]) : '';
            const empDept = deptIdx >= 0 && rowCells[deptIdx] ? cleanText(rowCells[deptIdx]) : '';

            const title = empName || empCode || rowCells[0] || 'Employee Record';
            const subtitleParts = [];
            if (empCode && empName) subtitleParts.push(empCode);
            if (empDept) subtitleParts.push(empDept);
            const subtitle = subtitleParts.join(' • ');

            const metrics: string[] = [];
            for (let i = 0; i < cleanHeaders.length; i++) {
              if (i === codeIdx || i === nameIdx || i === deptIdx) continue;
              const label = cleanHeaders[i];
              const val = rowCells[i] ? formatInlineMarkdown(rowCells[i]) : '-';
              if (label && val) {
                metrics.push(`
                  <div class="card-metric-row">
                    <span class="metric-label-text">${formatInlineMarkdown(label)}</span>
                    <span class="metric-value-text">${val}</span>
                  </div>
                `);
              }
            }

            cards.push(`
              <div class="comparison-card">
                <div class="card-header-box">
                  <div class="card-emp-title">${formatInlineMarkdown(title)}</div>
                  ${subtitle ? `<div class="card-emp-subtitle">${formatInlineMarkdown(subtitle)}</div>` : ''}
                </div>
                <div class="card-metrics-grid">
                  ${metrics.join('')}
                </div>
              </div>
            `);
          }
          cardsHtml = `<div class="chat-comparison-cards">${cards.join('')}</div>`;
        }
      }

      const tableHtml = `<div class="table-responsive"><table class="chat-md-table"><thead><tr>${headerHtml}</tr></thead><tbody>${bodyRows}</tbody></table></div>`;

      return cardsHtml ? `${cardsHtml}${tableHtml}` : tableHtml;
    };

    const rawLines = value.split(/\r?\n/);
    const processedBlocks: string[] = [];
    let tableLines: string[] = [];
    let inTable = false;

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i];
      if (isTableRow(line)) {
        tableLines.push(line);
        inTable = true;
      } else {
        if (inTable) {
          processedBlocks.push(renderTable(tableLines));
          tableLines = [];
          inTable = false;
        }
        processedBlocks.push(line);
      }
    }
    if (inTable && tableLines.length > 0) {
      processedBlocks.push(renderTable(tableLines));
    }

    const outputLines: string[] = [];
    let inUl = false;
    let inOl = false;

    for (const block of processedBlocks) {
      if (block.startsWith('<div') || block.startsWith('<table')) {
        if (inUl) { outputLines.push('</ul>'); inUl = false; }
        if (inOl) { outputLines.push('</ol>'); inOl = false; }
        outputLines.push(block);
        continue;
      }

      let line = block;
      if (/^#### (.*$)/.test(line)) {
        if (inUl) { outputLines.push('</ul>'); inUl = false; }
        if (inOl) { outputLines.push('</ol>'); inOl = false; }
        outputLines.push(line.replace(/^#### (.*$)/, '<h5 class="md-h5">$1</h5>'));
        continue;
      }
      if (/^### (.*$)/.test(line)) {
        if (inUl) { outputLines.push('</ul>'); inUl = false; }
        if (inOl) { outputLines.push('</ol>'); inOl = false; }
        outputLines.push(line.replace(/^### (.*$)/, '<h4 class="md-h4">$1</h4>'));
        continue;
      }
      if (/^## (.*$)/.test(line)) {
        if (inUl) { outputLines.push('</ul>'); inUl = false; }
        if (inOl) { outputLines.push('</ol>'); inOl = false; }
        outputLines.push(line.replace(/^## (.*$)/, '<h3 class="md-h3">$1</h3>'));
        continue;
      }
      if (/^# (.*$)/.test(line)) {
        if (inUl) { outputLines.push('</ul>'); inUl = false; }
        if (inOl) { outputLines.push('</ol>'); inOl = false; }
        outputLines.push(line.replace(/^# (.*$)/, '<h2 class="md-h2">$1</h2>'));
        continue;
      }

      if (/^\s*[\*\-]\s+(.*$)/.test(line)) {
        if (inOl) { outputLines.push('</ol>'); inOl = false; }
        if (!inUl) { outputLines.push('<ul class="md-ul">'); inUl = true; }
        const content = line.replace(/^\s*[\*\-]\s+(.*$)/, '$1');
        outputLines.push(`<li class="md-li">${formatInlineMarkdown(content)}</li>`);
        continue;
      }

      if (/^\s*\d+\.\s+(.*$)/.test(line)) {
        if (inUl) { outputLines.push('</ul>'); inUl = false; }
        if (!inOl) { outputLines.push('<ol class="md-ol">'); inOl = true; }
        const content = line.replace(/^\s*\d+\.\s+(.*$)/, '$1');
        outputLines.push(`<li class="md-oli">${formatInlineMarkdown(content)}</li>`);
        continue;
      }

      if (inUl) { outputLines.push('</ul>'); inUl = false; }
      if (inOl) { outputLines.push('</ol>'); inOl = false; }

      if (line.trim().length === 0) {
        outputLines.push('');
      } else {
        outputLines.push(formatInlineMarkdown(line));
      }
    }

    if (inUl) outputLines.push('</ul>');
    if (inOl) outputLines.push('</ol>');

    let finalHtml = '';
    for (let i = 0; i < outputLines.length; i++) {
      const curr = outputLines[i];
      if (!curr) continue;
      const isBlock = /^(<div|<h2|<h3|<h4|<h5|<ul|<ol|<\/ul|<\/ol|<li|<\/li)/.test(curr);
      finalHtml += curr;
      if (i < outputLines.length - 1) {
        const next = outputLines[i + 1];
        const nextIsBlock = /^(<div|<h2|<h3|<h4|<h5|<ul|<ol|<\/ul|<\/ol|<li|<\/li)/.test(next);
        if (!isBlock && !nextIsBlock) {
          finalHtml += '<br>';
        }
      }
    }

    return this.sanitizer.bypassSecurityTrustHtml(finalHtml);
  }
}
