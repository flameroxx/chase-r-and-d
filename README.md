# chase-r-and-d

Portal de desenvolvimento de produtos da CHASE. Aplicação Ruby on Rails independente. A interface usa os estilos e o fluxo do portal de origem com uma API própria.

## Estrutura

- Ruby 4.0.10, Rails 8.1.4.1, Active Record, MySQL com utf8mb4, Puma, Devise, Active Storage e Sidekiq.
- Horário de Brasília para a operação, UTC para persistência e português do Brasil na interface.
- `app/services/portal` concentra validações, leitura do painel, revisão de campos, pedidos e arquivos.
- `app/controllers/api` declara as operações autenticadas. Fornecedores veem as próprias fichas e somente as coleções concedidas.
- `app/views` e `public/portal` preservam os formulários, navegação por hash e estilos, sem uma etapa de compilação com dados comerciais.
- `db/migrate` contém somente a estrutura. A base inicial não possui contas, fornecedores, pedidos ou produtos.

## Verificação estática

Com Node e PowerShell já disponíveis, execute na raiz do projeto.

```powershell
node --test --test-reporter=spec test/static_contract.test.mjs
.\script\audit_portal.ps1 -Archive $caminhoLocalDoZip
.\script\preflight.ps1
```

O auditor compara declarações, ativos e identificadores em memória. Não executa JavaScript nem SQL do pacote. O pré-deploy verifica o índice Git e sinaliza ferramentas ausentes no host. Valide o Rails em Linux antes da publicação. Nenhum desses comandos provisiona infraestrutura.

## Validação funcional futura

Consulte [Preparação para o Heroku](docs/pre-deploy.md) e [Mapa da migração](docs/migracao.md). O workflow manual **Verificar R&D** usa um runner isolado do GitHub e MySQL descartável. Não publica a aplicação. O código não usa o banco, os repositórios de arquivos, os usuários, as chaves ou as filas de outros projetos.
