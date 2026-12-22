# APP ONE — ONE Talents Agency

Sistema interno de gestão, versão 0.1.0 (Etapa 03).

## Implantação
- Site estático: GitHub Pages, branch `main`, pasta raiz.
- Backend: projeto Supabase APP-ONE-TALENTS. Somente a chave publicável é utilizada no navegador.
- Login: nome de usuário normalizado, associado ao identificador técnico `usuario@app-one.invalid` no Supabase Auth. Não há cadastro público no APP. O administrador deve desativar novos cadastros no painel Auth e provisionar contas manualmente até a interface administrativa ser concluída.
- Para vincular uma conta Auth ao APP, o administrador cria o usuário e os vínculos ativos com perfil e unidade no banco. A entrada exige os três componentes: autenticação, usuário ativo e permissões válidas.
- A senha é gerenciada pelo Supabase Auth, nunca armazenada nas tabelas do aplicativo. Para redefinição, procure o administrador.
- O dashboard usa RLS e contagens autorizadas. As etapas operacionais, gestão completa de usuários, contratos e taxas de conversão serão implementadas separadamente.
- A PWA armazena somente arquivos públicos da interface no cache do service worker. Login e dados exigem internet.

## Desenvolvimento
Sirva a raiz em HTTP local para testar a interface e HTTPS para usar a PWA. Não inclua credenciais administrativas ou dados pessoais neste repositório público.

Teste de autenticação isolado (respostas simuladas): `node tests/auth.test.mjs`. O login real deve ser validado no site publicado com uma conta autorizada.
