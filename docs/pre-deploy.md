# Preparação do CHASE R&D para o Heroku

Roteiro de verificação para o ambiente independente do R&D. Conferir o estado real do app, dos recursos e das permissões a cada release.

## Antes de integrar na main

- [ ] Obter autorização para preparar Ruby e as gems. Resolver o Gemfile com Bundler em um ambiente limpo e incluir o `Gemfile.lock` do R&D com suporte à plataforma Linux do Heroku. Conferir a disponibilidade da versão exata de Ruby e Rails e das bibliotecas cliente MySQL no stack escolhido. Não reutilizar o lockfile de outro projeto.
- [ ] Usar MySQL local exclusivo e credenciais limitadas a `chase_rd_development` e `chase_rd_test`. O adaptador é mysql2. A configuração usa loopback e as variáveis opcionais `RD_LOCAL_DB_USER`, `RD_LOCAL_DB_PASSWORD` e `RD_LOCAL_DB_PORT`. Remover URLs genéricas da sessão de teste e conferir o destino efetivo.
- [ ] Somente após autorização, executar em ambiente de teste isolado `bundle check`, `bin/rails db:prepare`, `bin/rails zeitwerk:check`, `bin/rails routes` e `bin/rails test` com `RAILS_ENV=test`. Validar que nenhuma tarefa usou recursos externos.
- [ ] Testar o cadastro do primeiro administrador por terminal com `bin/rails rd:bootstrap` somente em uma base dedicada autorizada. O comando não grava a senha no histórico do terminal. O administrador cria contatos com senhas individuais. Homologar a troca e recuperação de senha antes de disponibilizar acessos reais.
- [ ] Testar login, logout, CSRF, restrições entre empresas, formulários, versões, anexos, preços, pedidos e telas em desktop e celular. Testar ACL de coleções com e sem concessão. Conferir logs e evitar dados pessoais.
- [ ] Conferir `git diff --cached --check`, lista de arquivos, histórico e ausência de dados comerciais, variáveis preenchidas, chaves, ZIPs, anexos e exportações. Preparar integração por avanço direto ou merge revisado, preservando o histórico. Não usar push forçado.

## Risco de deploy automático

A origem do histórico é o commit 3a829b2. O workflow de testes em .github/workflows/verify.yml é manual e usa permissões de leitura. Um push não aciona esse workflow. Verificar integrações externas separadamente.

Antes de qualquer push, inclusive de uma branch de trabalho, conferir novamente a ponta da main, alterações em workflows, GitHub Actions, GitHub Apps instalados com acesso, webhooks, pipelines externos, repositório de destino e deploy automático por branch nas contas Heroku pertinentes. Verificar hooks locais, destino efetivo do push, proteções e checks da main. Se houver gatilho ativo ou dúvida sobre o destino, interromper a publicação e apresentar o risco. Não desabilitar integrações sem autorização. Apresentar o diff e os testes ao responsável antes do envio.

## Recursos exclusivos para homologação e produção

Preparar ambientes separados com MySQL compatível com utf8mb4, transações e TLS verificado, Redis privado para Sidekiq e bucket S3 privado compatível com Bucketeer. Verificar disponibilidade, limites, região, custo, backup e restauração antes do provisionamento. Não compartilhar recursos, contas técnicas ou chaves com outros projetos.

| Grupo | Nomes de configuração, sem valores |
| --- | --- |
| Rails | `RAILS_ENV`, `SECRET_KEY_BASE`, `RD_APP_HOST`, `RAILS_MAX_THREADS` |
| MySQL | `JAWSDB_URL` do add-on exclusivo ou `RD_DB_HOST`, `RD_DB_PORT`, `RD_DB_NAME`, `RD_DB_USER`, `RD_DB_PASSWORD`, `RD_DB_SSL_CA` |
| Sidekiq | `RD_JOBS`, `RD_REDIS_URL` ou `REDIS_URL`, `RD_REDIS_CA` ou `RD_REDIS_CERT_DER` |
| Active Storage | `BUCKETEER_AWS_ACCESS_KEY_ID`, `BUCKETEER_AWS_SECRET_ACCESS_KEY`, `BUCKETEER_AWS_REGION`, `BUCKETEER_BUCKET_NAME` |

`PORT` é atribuído pelo Heroku. `RD_APP_HOST` deve ser apenas o hostname autorizado do aplicativo, sem protocolo. O domínio previsto de produção é `rd.chasebrasil.com`. A infraestrutura deve proporcionar variáveis na fase de inicialização, no release e, caso necessário, no build. A presença de `DATABASE_URL` ou `PRIMARY_DATABASE_URL` interrompe o carregamento por segurança. Conferir compatibilidade com o provedor MySQL antes de escolher o plano. Dimensionar conexões somando os processos web e worker. Confirmar o certificado da autoridade MySQL e o TLS de Redis.

Até ativar a fila, o Active Job executa em modo inline. Só escalar o worker após configurar RD_JOBS=sidekiq e validar o Redis dedicado com TLS. Para os endereços RDS da região us-east-1, o arquivo config/rd-rds-us-east-1.crt contém somente os [certificados raiz públicos da AWS](https://truststore.pki.rds.amazonaws.com/us-east-1/us-east-1-bundle.pem). Confirmar a região e ajustar RD_DB_SSL_CA se exigido pelo provedor.

No Heroku Key-Value Store com nome interno diferente do host público, `RD_REDIS_CERT_DER` contém o certificado público final da instância em DER codificado em Base64. Ele tem precedência sobre a opção de CA. A conexão exige TLS 1.2 ou superior e confere o certificado completo no lugar do nome DNS externo. A primeira associação depende da confiança no certificado observado no destino fornecido pelo Heroku. Conferir o vínculo, o nome interno, as assinaturas, a validade e a correspondência por uma segunda conexão antes de usar a fila. Uma rotação interrompe as conexões. Revalidar o destino e o novo certificado, testar que um certificado diferente é rejeitado e verificar o PING antes de atualizar a configuração. Nunca copiar o valor de outra instância ou habilitar substituição automática.

O Procfile declara migrações na fase de release, Puma no processo web e Sidekiq em worker separado. O projeto usa arquivos públicos estáticos e não precisa compilar o ZIP. Não há integração automática configurada por estes arquivos.

## Antes de qualquer publicação

- [ ] Validar build limpo, boot, migrações, processamento de fila e acesso privado aos arquivos em homologação. Conferir `/up` e depois testar separadamente o banco, Redis e armazenamento. O endpoint de saúde sozinho não os comprova.
- [ ] Ensaiar backup e restauração de MySQL e dos anexos. Planejar reversão do código e dos dados separadamente. Reverter o release não desfaz alterações no banco.
- [ ] Reconciliar as fontes conforme o [mapa de migração](migracao.md) e homologar com a responsável.
- [ ] Solicitar aprovação específica antes do push, da publicação e da alteração do DNS. Configurar o domínio, CNAME indicado pelo Heroku e HTTPS apenas na etapa autorizada.
