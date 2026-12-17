# Diatinf X

Uma rede social acadêmica mobile-first para a comunidade Infoweb, inspirada em um feed de micropublicações. O projeto reúne frontend web e API REST no mesmo repositório, com uma interface baseada na paleta visual da DIATINF.

## Relato da atividade

- **Aluna:** Analy Souza de Lima
- **GitHub:** [souzanaly](https://github.com/souzanaly)
- **LinkedIn:** [Analy Souza de Lima](https://www.linkedin.com/in/analy-souza-a30481435/)
- **Repositório:** [souzanaly/2026-3-1-atividade-fullstack](https://github.com/souzanaly/2026-3-1-atividade-fullstack)

O repositório de trabalho está no perfil da aluna, como fork do projeto da disciplina.

## Componentes e tecnologias

- **Frontend (`/web`):** HTML, CSS e JavaScript; layout responsivo mobile-first, navegação pelo feed, busca, perfis públicos, criação de publicações, comentários e avaliações.
- **Backend (`/api`):** API REST em Node.js, usando módulos nativos para servidor HTTP, validação, autenticação e persistência.
- **Persistência:** arquivo JSON local (`api/data.json`), criado automaticamente na primeira execução e excluído do Git.
- **Autenticação:** cadastro e login com nome de usuário e senha; senhas armazenadas com scrypt e rotas de escrita protegidas por token.
- **Testes:** runner nativo `node:test`, sem dependências adicionais.
- **Paleta:** azul `#0C3453`, laranja `#CE701B` e `#F1881D`, amarelo `#FDC616`, creme `#F9EBC2` e azul-claro `#A4BCCC`.

## Protótipo e funcionalidades

O protótipo foi desenvolvido diretamente na interface, inspirado nas referências [`diatinf-x.jpg`](diatinf-x.jpg) e [`diatinf-x-desktop.jpg`](diatinf-x-desktop.jpg). A tela inicial apresenta o feed global e oferece busca, criação de publicação, perfil e lista das próprias publicações. Perfis são públicos; publicações aceitam texto, comentários e avaliações de 1 a 3 estrelas.

Funcionalidades disponíveis:

- Feed público com busca por texto, nome ou usuário; quando autenticada, a pessoa vê as publicações da comunidade, exceto as próprias.
- Cadastro e login com senha; a sessão permanece no navegador por até sete dias.
- Criação de publicações e comentários de texto, com limite de 280 caracteres.
- Avaliação de cada publicação com 1, 2 ou 3 estrelas; cada pessoa pode atualizar sua avaliação.
- Consulta de perfis públicos e da lista de publicações da própria conta.
- Interface adaptada para celular e desktop, com navegação móvel.

O servidor fornece os arquivos do frontend e a API pela mesma origem. As principais rotas são:

| Método | Rota | Ação |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Criar conta |
| `POST` | `/api/auth/login` | Entrar |
| `GET` | `/api/auth/me` | Consultar a sessão autenticada |
| `GET` | `/api/posts?q=termo` | Listar e pesquisar publicações |
| `GET` | `/api/posts?mine=true` | Listar publicações da pessoa autenticada |
| `POST` | `/api/posts` | Criar publicação |
| `GET` | `/api/posts/:id/comments` | Listar comentários |
| `POST` | `/api/posts/:id/comments` | Comentar |
| `PUT` | `/api/posts/:id/rating` | Avaliar com 1, 2 ou 3 estrelas |
| `GET` | `/api/users/:username` | Consultar perfil público |
| `GET` | `/api/users/:username/posts` | Consultar publicações de um perfil |

### Conta de demonstração

As contas de exemplo são `maria`, `carlos`, `pedro` e `ana`, todas com a senha `diatinf123`. Também é possível criar uma nova conta pela tela de login.

## Interações com IA

Utilizei o assistente de IA integrado ao VS Code para interpretar os requisitos da atividade, definir a arquitetura e a paleta visual, implementar a interface web e a API, documentar as rotas e criar testes automatizados. As decisões e alterações foram revisadas e validadas com testes locais.

## Execução do projeto

Requisitos: Node.js 20 ou superior. Não é necessário instalar dependências.

```bash
npm start
```

Abra [http://localhost:3000](http://localhost:3000). Para experimentar, entre com `maria` e a senha `diatinf123`, ou crie uma conta pela opção **Entrar**. As contas de demonstração e algumas publicações iniciais são criadas automaticamente na primeira execução.

Os dados são salvos localmente em `api/data.json` (arquivo ignorado pelo Git). Para manter as sessões válidas após reiniciar o servidor, configure uma chave estável na variável de ambiente `SESSION_SECRET`. Este armazenamento em arquivo é destinado à atividade e ao desenvolvimento local.

Execute os testes automatizados com:

```bash
npm test
```

### Vídeo de demonstração

**Título:** Diatinf X — Comunidade em Movimento

**Link:** pendente de publicação do vídeo no GitHub.
[video](/Diatinf%20X%20—%20comunidade%20em%20movimento%20-%20Google%20Chrome%202026-12-17%2011-56-00.mp4)
