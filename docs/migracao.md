# Mapa da migração

## Decisões de arquitetura

Foram consultadas em leitura as versões, dependências, organização MVC, adaptador de banco, configurações de ambiente e processos declarados no Honey. O R&D é uma aplicação separada. O arquivo legado de implantação indicava Ruby antigo. A referência escolhida foi a combinação da versão do Ruby, Dockerfile e lockfile do projeto de referência. O uso real em produção não foi verificado.

A configuração segue o padrão de MySQL, Puma, Devise, Active Storage com armazenamento S3 privado, Active Job e Sidekiq. Foram omitidas as integrações e filas específicas de outros sistemas. O R&D usa os padrões do Rails 8.1 em projeto novo. Manteve-se o JavaScript original da interface onde possível para reduzir mudanças visuais. O portal não usa ChatGPT como provedor de identidade.

| Área | Implementação local | Confirmação necessária |
| --- | --- | --- |
| Painel, filtros e fichas | ERB, CSS, módulos JS e API de produtos | Comparar com o original em celular e desktop |
| Login | Devise, senha individual, sem autocadastro, sessão de 8 horas | Testar expiração, bloqueio e fluxo de entrega de acesso |
| Admin e fornecedores | Conta vinculada à empresa, acesso por ficha e permissão por coleção | Homologar com duas empresas de teste e revisar permissões |
| Histórico | Revisões por campo, versão e autor, bloqueios de linha e índice único | Exercitar edições simultâneas em MySQL |
| Contrato e pagamentos | Pedido numerado compartilhado dentro do fornecedor, rascunho por ficha, totais em centavos | Conferir o vínculo entre fichas, transferências e histórico |
| Cronograma e provas | Datas, até três pilotos, fichas de prova, anexos e plano de lançamento | Comparar prazos e regras de cada fornecedor |
| Preços e multas | Preço derivado no servidor e simulação de multa na interface | Validar exemplos com a equipe antes de usar operacionalmente |
| Coleções | Cadastro, edição, catálogo, seleção de modelos e acesso explícito por empresa | Revisar catálogo e permissões iniciais |
| Anexos | Active Storage privado e download autenticado por revisão | Testar persistência após reinício, arquivos inválidos, PDF, DOCX e fotos |

## Dados e preservação do histórico comercial

O pacote original continua fora do repositório. A migração de dados ainda não foi executada. As tabelas aceitam identificadores públicos estáveis, revisões históricas, metadados de origem e comparações de contrato. A futura carga precisa de um importador revisado, com simulação sem escrita e controle de duplicidade.

1. Confirmar com a responsável qual é a base mais recente. O pacote pode não conter alterações posteriores no ambiente hospedado.
2. Conciliar JSON e SQL como dados. Foram identificadas cinco fichas com uma revisão adicional de observações no SQL. Não descartar versões nem escolher automaticamente a fonte mais recente.
3. Preparar fora do Git uma relação de origem para fornecedor, ficha, revisão, pedido, coleção, posição, modelo e anexo. Preservar autor, data, ordem das fotos e vínculos. Não importar sessões nem senhas.
4. Mapear as regras antes vinculadas a nomes fixos para a configuração por fornecedor e conceder acesso a cada coleção de modo explícito. O padrão inicial restringe a visualização à equipe interna.
5. Validar os totais de referência do pacote em ambiente isolado. São 4 fornecedores, 87 fichas, 10 coleções, 128 nomes no catálogo e 93 arquivos únicos. Conferir integridade por hash, autoria, campos faltantes e valores com a responsável.
6. Após aprovação, ensaiar restauração e reversão antes de qualquer carga definitiva.

A demonstração de ficha e de multa usa dados sintéticos. O simulador local baseado em IndexedDB e a troca de perfil sem autenticação foram excluídos da aplicação publicada por projeto. A simulação de perfis para homologação deve usar contas independentes de teste. A lista de modelos reais é preenchida por dados autorizados e pelas fichas do R&D.

## Limites da revisão

A presença das mesmas funções e regras declaradas não demonstra equivalência em execução. A autenticação e parte da navegação mudaram. A suíte Rails e as migrações passaram em MySQL 8.4 isolado. Falta confirmar o comportamento em navegador e a integração com os serviços dedicados. A limitação de tentativas de login atual é por processo. Antes de escalar, usar um contador compartilhado e testar o bloqueio entre processos.
