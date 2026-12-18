# -*- coding: utf-8 -*-
import os

scss_path = r'd:\Payroll-front\Payroll-System\src\app\features\auth\pages\login\login.component.scss'

with open(scss_path, 'r', encoding='utf-8') as f:
    scss = f.read()

scss = scss.replace('''
.login-top-graphic {
  position: relative;
  width: 120px;''', '''
.login-top-graphic {
  position: relative;
  width: 120px;
  margin-left: auto;
  margin-right: auto;''')

with open(scss_path, 'w', encoding='utf-8') as f:
    f.write(scss)

print("Fixes 2 applied")
