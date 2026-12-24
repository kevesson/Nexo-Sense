# Nexo Sense

Flashcards com repetição espaçada. **Aprenda no seu ritmo.**

Os dados ficam no navegador de cada pessoa, sem login. A sincronização entre aparelhos é opcional: usa um código secreto, e os dados são criptografados antes de ir para a nuvem (Supabase, regras em `supabase/migrations`).

## Rodar no computador (Mac ou Windows)

Precisa do [Node.js](https://nodejs.org) 24 ou mais novo.

```
npm install
npm run dev
```

- `npm test`: roda os testes
- `npm run build`: gera a versão final em `dist`

## Documentos

- [Planejamento](docs/planejamento.md)
- [Manual da marca](docs/manual-da-marca.md): logo, símbolo e cores oficiais
- [Identidade visual](docs/identidade-visual.md): interface, temas e linguagem

Os arquivos do logo ficam em `brand/`. Quando os dois documentos divergirem, vale o manual da marca.
