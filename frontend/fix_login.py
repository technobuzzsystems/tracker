# -*- coding: utf-8 -*-
import os
import re

html_path = r'd:\Payroll-front\Payroll-System\src\app\features\auth\pages\login\login.component.html'
scss_path = r'd:\Payroll-front\Payroll-System\src\app\features\auth\pages\login\login.component.scss'

# 1. Update HTML
with open(html_path, 'r', encoding='utf-8') as f:
    html = f.read()

# Remove the dashboard illustration
html = re.sub(r'<!-- CSS Dashboard Illustration -->.*?</div>\s*</div>\s*</div>\s*</div>', '</div>\n  </div>', html, flags=re.DOTALL)

# Fix the emoji
html = html.replace('<span>??</span>', '<span class="wave-emoji">&#128075;</span>')
html = html.replace('Welcome Back! ??', 'Welcome Back! <span class="wave-emoji">&#128075;</span>')

with open(html_path, 'w', encoding='utf-8') as f:
    f.write(html)


# 2. Update SCSS
css_fixes = """
.custom-login-form {
  width: 100%;
}
.input-group {
  width: 100%;
  margin-bottom: 20px;
}
.input-wrapper {
  width: 100%;
}
.wave-emoji {
  display: inline-block;
  animation: wave 2.5s infinite;
  transform-origin: 70% 70%;
}
@keyframes wave {
  0% { transform: rotate( 0.0deg) }
  10% { transform: rotate(14.0deg) }
  20% { transform: rotate(-8.0deg) }
  30% { transform: rotate(14.0deg) }
  40% { transform: rotate(-4.0deg) }
  50% { transform: rotate(10.0deg) }
  60% { transform: rotate( 0.0deg) }
  100% { transform: rotate( 0.0deg) }
}
"""

with open(scss_path, 'a', encoding='utf-8') as f:
    f.write(css_fixes)

print("Fixed")
