# -*- coding: utf-8 -*-
import os
import re

scss_path = r'd:\Payroll-front\Payroll-System\src\app\features\auth\pages\login\login.component.scss'

with open(scss_path, 'r', encoding='utf-8') as f:
    scss = f.read()

# Update .login-left background
scss = re.sub(r'background: linear-gradient.*?;\n', "background: url('../../../../../assets/images/login_bg_premium.png') no-repeat center center / cover;\n", scss)

# Hide the abstract circles/dots since we have an image now
scss = scss.replace('.bg-abstract {\n  position: absolute;', '.bg-abstract {\n  display: none;\n  position: absolute;')

# Change text colors in left-content to white
# 1. brand-text
scss = scss.replace('color: #1e1b4b;', 'color: #ffffff;') # h3
scss = scss.replace('color: #6b7280;', 'color: rgba(255, 255, 255, 0.7);') # p - wait, this might affect right side too

# Let's be more specific
scss = scss.replace('.brand-text h3 {\n  margin: 0;\n  font-size: 22px;\n  font-weight: 700;\n  color: #1e1b4b;\n}', '.brand-text h3 {\n  margin: 0;\n  font-size: 22px;\n  font-weight: 700;\n  color: #ffffff;\n}')
scss = scss.replace('.brand-text p {\n  margin: 2px 0 0;\n  font-size: 14px;\n  color: #6b7280;\n  font-weight: 500;\n}', '.brand-text p {\n  margin: 2px 0 0;\n  font-size: 14px;\n  color: rgba(255,255,255,0.8);\n  font-weight: 500;\n}')

# Hero Section
scss = scss.replace('.hero-section h1 {\n  font-size: 42px;\n  font-weight: 800;\n  color: #111827;\n  line-height: 1.2;\n  margin: 0 0 16px 0;\n}', '.hero-section h1 {\n  font-size: 42px;\n  font-weight: 800;\n  color: #ffffff;\n  line-height: 1.2;\n  margin: 0 0 16px 0;\n}')
scss = scss.replace('.hero-sub {\n  font-size: 16px;\n  color: #4b5563;\n  line-height: 1.6;\n  margin: 0;\n}', '.hero-sub {\n  font-size: 16px;\n  color: rgba(255,255,255,0.9);\n  line-height: 1.6;\n  margin: 0;\n}')
scss = scss.replace('.highlight {\n  color: #6366f1;\n}', '.highlight {\n  color: #a5b4fc;\n}') # make highlight a bit lighter for dark bg

# Feature list
scss = scss.replace('.f-text h4 {\n  margin: 0;\n  font-size: 15px;\n  font-weight: 700;\n  color: #1f2937;\n}', '.f-text h4 {\n  margin: 0;\n  font-size: 15px;\n  font-weight: 700;\n  color: #ffffff;\n}')
scss = scss.replace('.f-text p {\n  margin: 2px 0 0;\n  font-size: 13px;\n  color: #6b7280;\n}', '.f-text p {\n  margin: 2px 0 0;\n  font-size: 13px;\n  color: rgba(255,255,255,0.7);\n}')

# Make feature icons background semi-transparent white instead of solid colors so they fit the theme
scss = scss.replace('.f-icon-box.purple { background: #e0e7ff; color: #4f46e5; }', '.f-icon-box.purple { background: rgba(255,255,255,0.2); color: #ffffff; backdrop-filter: blur(5px); }')
scss = scss.replace('.f-icon-box.green { background: #dcfce7; color: #10b981; }', '.f-icon-box.green { background: rgba(255,255,255,0.2); color: #34d399; backdrop-filter: blur(5px); }')
scss = scss.replace('.f-icon-box.orange { background: #ffedd5; color: #f97316; }', '.f-icon-box.orange { background: rgba(255,255,255,0.2); color: #fb923c; backdrop-filter: blur(5px); }')

# Fix logo box background
scss = scss.replace('.brand-logo-box {\n  width: 56px;\n  height: 56px;\n  background: #ffffff;\n', '.brand-logo-box {\n  width: 56px;\n  height: 56px;\n  background: rgba(255, 255, 255, 0.15);\n  backdrop-filter: blur(10px);\n  color: #ffffff;\n')

# If the background image is on the left, let's also give left-content a slight overlay or just rely on the dark image
# The image is quite dark so white text will pop perfectly.

with open(scss_path, 'w', encoding='utf-8') as f:
    f.write(scss)

print("Updated background")
