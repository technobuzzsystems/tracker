import os
import re

files = [
    r'd:\Payroll-front\Payroll-System\src\app\features\loans\components\loan-history\loan-history.component.ts',
    r'd:\Payroll-front\Payroll-System\src\app\features\loans\components\loan-application\loan-application.component.ts',
    r'd:\Payroll-front\Payroll-System\src\app\features\ess\pages\expense-list\expense-list.scss',
    r'd:\Payroll-front\Payroll-System\src\app\features\ess\pages\ess-payslips\ess-payslips.component.ts',
    r'd:\Payroll-front\Payroll-System\src\app\features\shifts\pages\my-shift\my-shift.component.ts',
    r'd:\Payroll-front\Payroll-System\src\app\features\profile\pages\profile\profile.component.scss',
]

for file_path in files:
    if os.path.exists(file_path):
        with open(file_path, 'r', encoding='utf-8') as f:
            content = f.read()
        
        # Replace specific container max-widths with 100%
        # Usually it's max-width: 1200px, 1100px, 800px, 900px, 1000px, etc.
        # But we need to be careful not to replace media queries: @media (max-width: 768px)
        
        # We can find max-width inside curly braces (which means regular css blocks, not media queries, though media queries wrap blocks)
        # Better: regex that looks for max-width:\s*\d+px; not preceded by @media
        
        new_content = re.sub(r'(?<!@media \()max-width:\s*\d+px;', 'max-width: 100%;', content)
        
        # Write back
        if content != new_content:
            with open(file_path, 'w', encoding='utf-8') as f:
                f.write(new_content)
            print(f"Updated {file_path}")
        else:
            print(f"No changes in {file_path}")
    else:
        print(f"File not found: {file_path}")

