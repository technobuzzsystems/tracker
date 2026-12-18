import os
import re

files = [
    r'd:\Payroll-front\Payroll-System\src\app\features\ess\pages\expense-form\expense-form.scss',
]

for file_path in files:
    if os.path.exists(file_path):
        with open(file_path, 'r', encoding='utf-8') as f:
            content = f.read()
        
        new_content = re.sub(r'(?<!@media \()max-width:\s*\d+px;', 'max-width: 100%;', content)
        
        if content != new_content:
            with open(file_path, 'w', encoding='utf-8') as f:
                f.write(new_content)
            print(f"Updated {file_path}")
        else:
            print(f"No changes in {file_path}")
