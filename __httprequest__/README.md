## Générer un cookie de session

Avec les secrets de l'environnement visé dans .env :

```shell
node --env-file=.env -e '
const { encode } = require("next-auth/jwt");
const jwt = require("jsonwebtoken");
const [id, role] = process.argv.slice(1);
const accessToken = jwt.sign({ id }, process.env.JWT_SECRET_KEY, { expiresIn: "1h" });
encode({ secret: process.env.NEXTAUTH_SECRET, token: { id, role, accessToken }, maxAge: 3600 }).then(console.log);
' <userId> REVIEWER
```

Puis dans le .http, remplace le header Authorization par :

```shell
Cookie: __Secure-next-auth.session-token=<valeur>
```

En local (http), le nom du cookie est `next-auth.session-token`, sans préfixe.