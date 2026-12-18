# -*- coding: utf-8 -*-
import os

scss_path = r'd:\Payroll-front\Payroll-System\src\app\features\auth\pages\login\login.component.scss'

with open(scss_path, 'r', encoding='utf-8') as f:
    scss = f.read()

scss = scss.replace('.login-right {\n  flex: 1;', '.login-right {\n  flex: 1;\n  position: relative;')

# Find .footer-copyright and replace it
import re
scss = re.sub(r'\.footer-copyright \{.*?\}', '.footer-copyright {\n  position: absolute;\n  bottom: 30px;\n  left: 0;\n  width: 100%;\n  text-align: center;\n  font-size: 13px;\n  color: #9ca3af;\n}', scss, flags=re.DOTALL)

with open(scss_path, 'w', encoding='utf-8') as f:
    f.write(scss)

print("Footer fixed")
