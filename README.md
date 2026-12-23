# APP ONE — ONE Talents Agency

Sistema interno de gestão, versão 0.2.4 (Etapa 04 — Captação).

## Implantação
- Site estático: GitHub Pages, branch `main`, pasta raiz.
- Backend: projeto Supabase APP-ONE-TALENTS. Somente a chave publicável é utilizada no navegador.
- Login: nome de usuário normalizado, associado ao identificador técnico `usuario@app-one.invalid` no Supabase Auth. Não há cadastro público no APP. O administrador deve desativar novos cadastros no painel Auth e provisionar contas manualmente até a interface administrativa ser concluída.
- Para vincular uma conta Auth ao APP, o administrador cria o usuário e os vínculos ativos com perfil e unidade no banco. A entrada exige os três componentes: autenticação, usuário ativo e permissões válidas.
- A senha é gerenciada pelo Supabase Auth, nunca armazenada nas tabelas do aplicativo. Para redefinição, procure o administrador.
- O dashboard usa RLS e contagens autorizadas. As etapas operacionais, gestão completa de usuários, contratos e taxas de conversão serão implementadas separadamente.
- A PWA armazena somente arquivos públicos da interface no cache do service worker. Os imports e arquivos de entrada têm a versão da publicação na URL; ao publicar, atualize as versões no HTML, módulos, service worker e testes. Login e dados exigem internet.

## Desenvolvimento
Sirva a raiz em HTTP local para testar a interface e HTTPS para usar a PWA. Não inclua credenciais administrativas ou dados pessoais neste repositório público.

Teste de autenticação isolado (respostas simuladas): `node tests/auth.test.mjs`. O login real deve ser validado no site publicado com uma conta autorizada.


## Módulo de captação
- Nova captação: formulário com cálculo de idade, local ativo, dados do responsável de menor, sem registro obrigatório de autorização formal na abordagem inicial. O registro usa a operação atômica `registrar_captacao`; duplicidade exata não cria pessoa nova e reabordagens preservam o histórico.
- Telefones de captação e edição usam máscara brasileira com DDD, 8 ou 9 dígitos, e são gravados apenas com números. Listagens exibem o formato padronizado, preservando links para WhatsApp.
- Minhas captações: busca, período, local, status, tipo, paginação, indicadores e contato pelo WhatsApp. `minhas_captacoes` e `resumo_minhas_captacoes` aplicam o escopo do usuário no servidor. O último local permanece selecionado enquanto a sessão está aberta.
- Lista diária de WhatsApp em Minhas captações: consulta própria por data, prévia no padrão Nome/Idade/Telefone/Responsável/Local/Obs, reabordagens identificadas nas observações, contatos indisponíveis omitidos; compartilhamento manual sem API (cópia integral de listas longas).
- Administração: cadastro, edição e inativação de locais. Equipe interna: carteira, status e correções permitidas pelo banco. Solicitações de correção possuem histórico próprio.
- A captação não cria registros de consentimento nem presume autorização de uso de imagem. A formalização de uso de imagem/divulgação fica para a contratação. Antes de usar dados reais, a agência deve validar a base legal, o aviso de privacidade, o atendimento de direitos e os prazos de retenção, com atenção especial ao melhor interesse de menores. Contatos inativos ou com restrições já registradas permanecem indisponíveis.
- Unificação de cadastros similares, correção de nascimento e ajuste integrado dos dados de responsáveis legais não são automáticos nesta versão. Agendamentos e contratos terão módulos específicos; a captação acompanha o status.
- Testes locais: `node tests/auth.test.mjs` e `node tests/captacao.test.mjs` e `node tests/captacao-flow.test.mjs` (DOM e API simuladas), além de `node tests/sw.test.mjs` (cache e revalidação). A validação ponta a ponta no ambiente publicado deverá ser feita com contas autorizadas e cadastros fictícios.
