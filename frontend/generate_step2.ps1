$basePath = "src"

# Environments
New-Item -Path "$basePath/environments" -ItemType Directory -Force | Out-Null
Set-Content -Path "$basePath/environments/environment.ts" -Value "export const environment = { production: true, apiBaseUrl: 'https://api.example.com', appName: 'Payroll System', version: '1.0.0' };"
Set-Content -Path "$basePath/environments/environment.development.ts" -Value "export const environment = { production: false, apiBaseUrl: 'http://localhost:3000/api', appName: 'Payroll System (Dev)', version: '1.0.0-dev' };"

# Core
$coreFolders = @("config", "constants", "models", "guards", "interceptors", "services", "enums", "utils")
foreach ($folder in $coreFolders) { New-Item -Path "$basePath/app/core/$folder" -ItemType Directory -Force | Out-Null }

Set-Content -Path "$basePath/app/core/config/app.config.ts" -Value "export const AppConfig = { defaultLanguage: 'en' };"
Set-Content -Path "$basePath/app/core/constants/app.constants.ts" -Value "export const AppConstants = { TOKEN_KEY: 'jwt_token' };"
Set-Content -Path "$basePath/app/core/models/api-response.model.ts" -Value "export interface ApiResponse<T> { data: T; message: string; status: number; }"
Set-Content -Path "$basePath/app/core/models/user.model.ts" -Value "export interface User { id: string; name: string; email: string; }"
Set-Content -Path "$basePath/app/core/enums/roles.enum.ts" -Value "export enum Roles { ADMIN = 'ADMIN', EMPLOYEE = 'EMPLOYEE', MANAGER = 'MANAGER' }"
Set-Content -Path "$basePath/app/core/utils/common.util.ts" -Value "export class CommonUtils { static noop() {} }"
Set-Content -Path "$basePath/app/core/guards/auth.guard.ts" -Value "import { CanActivateFn } from '@angular/router';`n`nexport const authGuard: CanActivateFn = (route, state) => { return true; };"
Set-Content -Path "$basePath/app/core/interceptors/jwt.interceptor.ts" -Value "import { HttpInterceptorFn } from '@angular/common/http';`n`nexport const jwtInterceptor: HttpInterceptorFn = (req, next) => { return next(req); };"
Set-Content -Path "$basePath/app/core/interceptors/error.interceptor.ts" -Value "import { HttpInterceptorFn } from '@angular/common/http';`n`nexport const errorInterceptor: HttpInterceptorFn = (req, next) => { return next(req); };"
Set-Content -Path "$basePath/app/core/services/auth.service.ts" -Value "import { Injectable } from '@angular/core';`n`n@Injectable({providedIn: 'root'})`nexport class AuthService {}"

# Shared
$sharedFolders = @("components", "directives", "pipes", "utils")
foreach ($folder in $sharedFolders) { New-Item -Path "$basePath/app/shared/$folder" -ItemType Directory -Force | Out-Null }
Set-Content -Path "$basePath/app/shared/utils/format.util.ts" -Value "export class FormatUtils {}"
Set-Content -Path "$basePath/app/shared/directives/.gitkeep" -Value ""
Set-Content -Path "$basePath/app/shared/pipes/.gitkeep" -Value ""

# Layout
New-Item -Path "$basePath/app/layout/footer" -ItemType Directory -Force | Out-Null
Set-Content -Path "$basePath/app/layout/footer/footer.component.ts" -Value "import { Component } from '@angular/core';`n`n@Component({ selector: 'app-footer', standalone: true, template: '<footer>Payroll System &copy; 2026</footer>' })`nexport class FooterComponent {}"

# Features
$features = @("auth", "dashboard", "employees", "payroll")
$featureSubfolders = @("components", "pages", "services", "models")
foreach ($feature in $features) {
    foreach ($sub in $featureSubfolders) { New-Item -Path "$basePath/app/features/$feature/$sub" -ItemType Directory -Force | Out-Null }
    
    $routesContent = "import { Routes } from '@angular/router';`n`nexport const routes: Routes = [];"
    $constantsContent = "export const $($feature.ToUpper())_CONSTANTS = {};"
    
    Set-Content -Path "$basePath/app/features/$feature/$($feature).routes.ts" -Value $routesContent
    Set-Content -Path "$basePath/app/features/$feature/$($feature).constants.ts" -Value $constantsContent
}

Write-Host "Folder structure generated successfully."
