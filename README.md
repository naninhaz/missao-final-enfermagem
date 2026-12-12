# Missão Final Enfermagem

A plataforma usa o Firebase Authentication e o Realtime Database. A aba **Amigos** usa o mesmo login. Ela permite compartilhar um código de amizade, aceitar pedidos, conversar em particular e consultar o status de conexão dos contatos aceitos.

## Ativar a aba Amigos

1. No projeto `missao-final-enfermagem` do Firebase, abra **Realtime Database → Regras**.
2. Compare as regras em vigor com [database.rules.json](./database.rules.json). Se houver mudanças posteriores nas regras em vigor, acrescente somente o bloco `social` dentro de `rules`. Preserve os outros blocos e a negativa de acesso geral na raiz.
3. Publique as regras. A aba aparece ao carregar o site com a versão do recurso e as regras ativas. A aba usa o caminho `social`; os caminhos anteriores permanecem disponíveis. O caminho vazio `social/status/v1` permite verificar se as novas regras foram publicadas sem consultar dados de usuários.

Com uma sessão administrativa do Firebase CLI, o equivalente ao passo de publicar as regras é:

```sh
firebase deploy --only database --project missao-final-enfermagem
```

Aplique esse comando somente depois de comparar as regras atuais com o arquivo. As mensagens são acessíveis apenas a participantes de amizades aceitas e observam os bloqueios do banco. A presença usa uma conexão por aba e se encerra quando a última conexão é fechada ou fica inativa.

## Discussões e avisos

A atualização das regras acrescenta o caminho vazio `social/status/v2` para indicar que a edição de @ e as discussões por tema estão habilitadas. O nome de usuário é reservado no banco de modo atômico. Tópicos e respostas são visíveis para contas autenticadas. Mensagens privadas continuam restritas aos participantes da amizade.

Os avisos de mensagem e pedido aparecem enquanto a plataforma está aberta. O navegador guarda o ponto até onde o usuário leu as conversas.

## Fotos em Amigos e Discussões

O perfil oferece a opção **Mostrar minha foto em Amigos e Discussões** quando as regras com `social/status/v3` estão publicadas. A foto original fica no perfil privado. Só quando a pessoa ativa a opção, a plataforma grava uma miniatura JPEG no perfil social, visível para contas autenticadas. Desmarcar a opção remove a miniatura. Uma nova foto atualiza a miniatura se o compartilhamento continuar ativo.

## Privacidade e segurança

Os documentos públicos ficam em `termos.html` e `privacidade.html`. Ao atualizar os termos, ajuste a data no documento e `TERMS_VERSION` em `app.js`. O aceite do cadastro é armazenado no caminho privado `users/{uid}/termosAceitos`.

A política de segurança de conteúdo fica no HTML porque a hospedagem atual é estática. Mantenha os scripts da interface em arquivos locais e ajuste a lista de origens permitidas quando uma integração for adicionada. As fontes são hospedadas junto ao site, com as licenças em `fontes/`. A preferência opcional de lembrar avisos vale apenas para o navegador usado.
