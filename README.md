# ✦ Recall — Repetição Espaçada

Plataforma de flashcards com algoritmo SM-2, Import/Export de progresso e geração por IA.

## Deploy no Vercel (3 passos)

### 1. Suba para o GitHub

Arraste esta pasta para um repositório novo em [github.com/new](https://github.com/new)  
ou via terminal:

```bash
git init
git add .
git commit -m "initial commit"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/recall.git
git push -u origin main
```

### 2. Conecte ao Vercel

1. Acesse [vercel.com](https://vercel.com) e faça login com GitHub
2. Clique em **"Add New Project"**
3. Selecione o repositório **recall**
4. Vercel detecta Vite automaticamente — clique **Deploy**

Pronto. Em ~1 minuto o app estará em `recall.vercel.app`.

### 3. (Opcional) Rodar localmente

```bash
npm install
npm run dev
```

Acesse `http://localhost:5173`

---

## Estrutura

```
recall/
├── index.html          # Entry point HTML
├── vite.config.js      # Config do Vite
├── package.json
└── src/
    ├── main.jsx        # Bootstrap React
    └── App.jsx         # App completo
```

## Tecnologias

- React 18 + Vite
- Algoritmo SM-2 (repetição espaçada)
- localStorage (persistência local)
- Anthropic API (geração de cartões por IA)
- Zero dependências externas de UI
