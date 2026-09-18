# ==========================================
# 1. ESTADI DE COMPILACIÓ (Node.js)
# ==========================================
FROM node:24-alpine AS builder

WORKDIR /app

# Copiem descriptors de dependències
COPY package.json package-lock.json* ./

# Instal·lem dependències de forma neta i reproduïble
RUN npm ci

# Copiem el codi font del projecte
COPY . .

# Compilem l'aplicació per a producció (genera la carpeta dist/)
RUN npm run build

# ==========================================
# 2. ESTADI DE SERVIDOR WEB (Nginx)
# ==========================================
FROM nginx:alpine

# Copiem la configuració optimitzada d'Nginx
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx-security-headers.conf /etc/nginx/security-headers.conf

# Copiem els fitxers estàtics generats per Vite
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
