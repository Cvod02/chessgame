# Scacco Matto

Gioco di scacchi in italiano con allenamento locale, stanze a codice e partite online classificate. Il server Next.js valida le mosse e salva partite e punteggi in PostgreSQL. Ogni profilo parte da 500 Elo.

## 1. Carica i file su GitHub

Estrai lo ZIP e apri un terminale nella cartella che contiene `package.json`. Crea su GitHub un repository vuoto, ad esempio `scacco-matto`. Puoi tenerlo privato. Su GitHub lascia deselezionate le opzioni per aggiungere README, .gitignore e licenza, così il primo commit sarà quello dei file estratti.

```powershell
git init -b main
git add .
git commit -m "Pubblica Scacco Matto"
git remote add origin https://github.com/TUO-UTENTE/scacco-matto.git
git push -u origin main
```

Sostituisci `TUO-UTENTE` con il tuo nome utente GitHub e, se diverso, cambia anche il nome del repository. In alternativa, dalla pagina del repository vuoto puoi scegliere **uploading an existing file** e caricare i file estratti mantenendo le cartelle.

[Guida GitHub per caricare un progetto esistente](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github)

## 2. Crea il database su Neon

1. Crea un progetto nel [pannello Neon](https://console.neon.tech/).
2. Nel progetto apri **SQL Editor**, seleziona il database che userai in produzione, incolla tutto il contenuto di `db/schema.sql` e premi **Run**. Puoi rieseguire lo script sullo stesso database.
3. Premi **Connect**. Seleziona lo stesso database, attiva **Connection pooling** e copia la stringa di connessione PostgreSQL completa, a partire da `postgresql://`.

La stringa di connessione contiene la password del database. Conservala nelle variabili d'ambiente di Vercel o in `.env.local` per lo sviluppo sul tuo computer.

[SQL Editor di Neon](https://neon.com/docs/get-started/query-with-neon-sql-editor) · [Connessione a Neon](https://neon.com/docs/get-started/connect-neon)

## 3. Importa il repository in Vercel

1. In Vercel scegli **Add New → Project** e importa `scacco-matto` da GitHub. Se il repository è privato e non compare, concedi all'app GitHub di Vercel accesso a quel repository.
2. Lascia **Framework Preset** su **Next.js** e **Root Directory** sulla radice del repository, dove si trova `package.json`. Il progetto specifica Node.js 24.
3. In **Environment Variables**, aggiungi `DATABASE_URL` con la stringa di Neon e premi **Deploy**. Se hai già pubblicato il progetto, aggiungila in **Settings → Environment Variables** per **Production**, poi esegui **Redeploy**.
4. Usa il dominio di produzione mostrato da Vercel per giocare e invitare gli amici. I nuovi push su `main` avviano un deploy di produzione.

[GitHub su Vercel](https://vercel.com/docs/git/vercel-for-github) · [Next.js su Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs) · [Variabili d'ambiente](https://vercel.com/docs/environment-variables)

## 4. Prova il multigiocatore

Apri il dominio di produzione in due browser o su due dispositivi. Nel primo crea una stanza. Nel secondo inserisci il codice nella sezione **Stanze private**. Muovi un pezzo e controlla che la mossa compaia sull'altra scacchiera. Se il link chiede un login Vercel ai tuoi amici, controlla **Settings → Deployment Protection** e l'accessibilità del dominio di produzione.

Il profilo si riconosce dal browser. Per una prova da solo, usa una finestra normale e una privata. Il database Vercel parte vuoto e i profili creati nel sito di anteprima non vengono importati.

[Protezione dei deploy Vercel](https://vercel.com/docs/deployment-protection)

## Esecuzione locale

Con Node.js 24, copia `.env.example` in `.env.local` e imposta `DATABASE_URL` con la connessione a un database che ha già eseguito `db/schema.sql`. Per lo sviluppo puoi usare un database o un branch Neon dedicato.

```powershell
npm ci
npm run dev
```

Apri [localhost:3000](http://localhost:3000). Per verificare la compilazione di produzione esegui `npm run build`.
