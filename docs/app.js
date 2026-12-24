(() => {
  "use strict";

  const OBJECTIF_MOTS = 100;
  const CLE_STOCKAGE = "plume.objectif";
  const CLE_STOCKAGE_API = "plume.cle";
  const API_URL = "https://openrouter.ai/api/v1/chat/completions";
  const MODELE = "deepseek/deepseek-v4.1-flash-1214";
  const TYPES = {
    orthographe: "Orthographe",
    grammaire: "Grammaire",
    conjugaison: "Conjugaison",
    accord: "Accord",
    ponctuation: "Ponctuation",
    syntaxe: "Syntaxe",
    vocabulaire: "Vocabulaire",
  };
  const STATUTS = {
    corrigee: "Corrigée",
    non_corrigee: "Pas corrigée",
    mal_corrigee: "Mal corrigée",
  };

  const PROMPT_SYSTEME = [
    "Tu es un correcteur professionnel de français. Analyse le texte d'un apprenant et repère ses erreurs.",
    "Tu NE DONNES AUCUNE CORRECTION : l'utilisateur doit corriger lui-même son texte.",
    "",
    "Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, sans balises Markdown, selon ce format exact :",
    "",
    "{",
    '  "erreurs": [',
    "    {",
    '      "extrait": "<portion exacte du texte original contenant l\'erreur>",',
    '      "type": "<orthographe | grammaire | conjugaison | accord | ponctuation | syntaxe | vocabulaire>",',
    '      "probleme": "<ce qui est incorrect, décrit sans jamais écrire la forme correcte>",',
    '      "regle": "<règle de français à appliquer, sans donner la réponse écrite>"',
    "    }",
    "  ],",
    '  "commentaire": "<remarque globale courte et encourageante, sans corriger le texte>"',
    "}",
    "",
    "Règles :",
    "- Écris tous les champs en français.",
    "- Interdit : écrire la forme corrigée, la bonne terminaison, le bon mot ou le texte corrigé. Explique seulement le problème et la règle.",
    "- N'invente pas d'erreur. Si le texte est correct, renvoie \"erreurs\": [].",
    "- Une entrée par erreur distincte, dans l'ordre d'apparition dans le texte.",
    '- "extrait" doit être copié exactement du texte original.',
  ].join("\n");

  const PROMPT_VALIDATION = [
    "Tu es un correcteur professionnel de français. Un apprenant a reçu la liste de ses erreurs (sans les corrections), puis il a réécrit son texte pour les corriger.",
    "Compare le TEXTE ORIGINAL, la liste des ERREURS REPÉRÉES et le TEXTE CORRIGÉ PAR L'APPRENANT.",
    "",
    "Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, sans balises Markdown, selon ce format exact :",
    "",
    "{",
    '  "resultats": [',
    "    {",
    '      "extrait": "<extrait exact repris de la liste des erreurs>",',
    '      "statut": "<corrigee | non_corrigee | mal_corrigee>",',
    '      "explication": "<feedback court en français>"',
    "    }",
    "  ],",
    '  "nouvelles_erreurs": [',
    "    {",
    '      "extrait": "<portion exacte du texte corrigé contenant une nouvelle erreur>",',
    '      "type": "<orthographe | grammaire | conjugaison | accord | ponctuation | syntaxe | vocabulaire>",',
    '      "probleme": "<ce qui est incorrect, décrit sans écrire la forme correcte>",',
    '      "regle": "<règle de français à appliquer, sans donner la réponse écrite>"',
    "    }",
    "  ],",
    '  "verdict": "<une phrase de bilan encourageante>"',
    "}",
    "",
    "Règles :",
    "- Un résultat par erreur de la liste, dans le même ordre, avec le même extrait.",
    '- "corrigee" : l\'erreur est entièrement et correctement corrigée dans le texte de l\'apprenant.',
    '- "non_corrigee" : la portion fautive n\'a pas changé.',
    '- "mal_corrigee" : la portion a changé mais reste incorrecte.',
    "- Pour non_corrigee et mal_corrigee : explique ce qui ne va pas ou ce qui manque, sans écrire la forme correcte.",
    "- Pour corrigee : dis en une phrase pourquoi la correction est juste.",
    '- "nouvelles_erreurs" : erreurs présentes dans le texte corrigé qui n\'étaient pas dans la liste d\'origine. Si aucune, renvoie [].',
  ].join("\n");

  const textarea = document.getElementById("texte");
  const compteurMots = document.getElementById("compteur-mots");
  const boutonVerifier = document.getElementById("verifier");
  const boutonValider = document.getElementById("valider");
  const boutonEffacer = document.getElementById("effacer");
  const zoneResultats = document.getElementById("zone-resultats");
  const compteurErreurs = document.getElementById("compteur-erreurs");
  const blocObjectif = document.getElementById("objectif");
  const objectifCompteur = document.getElementById("objectif-compteur");
  const objectifMessage = document.getElementById("objectif-message");
  const barre = document.getElementById("barre-remplissage");
  const barreConteneur = barre.parentElement;

  const boutonCle = document.getElementById("bouton-cle");
  const boutonCleTexte = document.getElementById("bouton-cle-texte");
  const panneauCle = document.getElementById("panneau-cle");
  const formulaireCle = document.getElementById("form-cle");
  const champCle = document.getElementById("champ-cle");
  const boutonSupprimerCle = document.getElementById("supprimer-cle");
  const messageCle = document.getElementById("cle-message");
  const boutonFermerCle = document.getElementById("fermer-cle");

  let verificationEnCours = false;
  let cycle = null; // { texteOriginal, erreurs } du dernier repérage
  let dernierTexteCompte = null; // texte dont les mots ont déjà été ajoutés à l'objectif

  /* ---------- Outils ---------- */

  function el(tag, classe, texte) {
    const noeud = document.createElement(tag);
    if (classe) noeud.className = classe;
    if (texte !== undefined) noeud.textContent = texte;
    return noeud;
  }

  function compterMots(texte) {
    const mots = texte.match(/[\p{L}\p{N}]+(?:[’'\-][\p{L}\p{N}]+)*/gu);
    return mots ? mots.length : 0;
  }

  function sansAccents(texte) {
    return texte
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function typeNormalise(type) {
    const cle = sansAccents(String(type || ""));
    if (TYPES[cle]) return cle;
    for (const connu of Object.keys(TYPES)) {
      if (cle.includes(connu) || connu.includes(cle)) return connu;
    }
    return "autre";
  }

  function normaliserStatut(statut) {
    const t = sansAccents(String(statut || ""));
    if (t.includes("mal")) return "mal_corrigee";
    if (t.includes("non") || t.includes("pas")) return "non_corrigee";
    if (t.includes("corrig")) return "corrigee";
    return "non_corrigee";
  }

  /* ---------- Clé API (stockée sur l'appareil) ---------- */

  function chargerCle() {
    try {
      return (localStorage.getItem(CLE_STOCKAGE_API) || "").trim();
    } catch (_) {
      return "";
    }
  }

  function enregistrerCle(cle) {
    try {
      localStorage.setItem(CLE_STOCKAGE_API, cle);
      return true;
    } catch (_) {
      return false;
    }
  }

  function effacerCle() {
    try {
      localStorage.removeItem(CLE_STOCKAGE_API);
    } catch (_) {
      /* rien à faire */
    }
  }

  function majBoutonCle() {
    const possede = Boolean(chargerCle());
    boutonCle.classList.toggle("possede", possede);
    boutonCleTexte.textContent = possede ? "Clé API enregistrée" : "Clé API";
    boutonSupprimerCle.classList.toggle("cache", !possede);
  }

  function ouvrirPanneauCle() {
    panneauCle.classList.remove("cache");
    const cle = chargerCle();
    champCle.value = "";
    champCle.placeholder = cle ? "Nouvelle clé (la clé actuelle reste active)" : "sk-or-v1-…";
    boutonFermerCle.classList.toggle("cache", !cle);
    champCle.focus();
  }

  function fermerPanneauCle() {
    panneauCle.classList.add("cache");
    messageCle.textContent = "";
    messageCle.className = "cle-message";
  }

  function afficherMessageCle(texte, genre) {
    messageCle.textContent = texte;
    messageCle.className = `cle-message${genre ? ` ${genre}` : ""}`;
  }

  /* ---------- Objectif quotidien ---------- */

  function dateDuJour() {
    const d = new Date();
    const mois = String(d.getMonth() + 1).padStart(2, "0");
    const jour = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${mois}-${jour}`;
  }

  function chargerObjectif() {
    const jour = dateDuJour();
    try {
      const brut = JSON.parse(localStorage.getItem(CLE_STOCKAGE) || "null");
      if (brut && brut.date === jour) {
        return {
          date: jour,
          mots: Number(brut.mots) || 0,
          textes: Array.isArray(brut.textes) ? brut.textes : [],
        };
      }
    } catch (_) {
      /* stockage illisible : on repart de zéro */
    }
    return { date: jour, mots: 0, textes: [] };
  }

  function sauverObjectif(etat) {
    try {
      localStorage.setItem(CLE_STOCKAGE, JSON.stringify(etat));
    } catch (_) {
      /* stockage indisponible : l'objectif reste en mémoire pour la session */
    }
  }

  function empreinteTexte(texte) {
    let h = 2166136261;
    for (let i = 0; i < texte.length; i += 1) {
      h ^= texte.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `${(h >>> 0).toString(36)}-${texte.length}`;
  }

  function motsNormalises(texte) {
    const mots = String(texte).match(/[\p{L}\p{N}]+(?:[’'\-][\p{L}\p{N}]+)*/gu);
    return mots ? mots.map((m) => sansAccents(m)) : [];
  }

  // Vrai si le texte est une version corrigée (ou retouchée) d'un texte déjà compté :
  // la plupart des mots sont les mêmes.
  function estCorrectionDe(texte, reference) {
    const motsA = motsNormalises(texte);
    const motsB = motsNormalises(reference);
    if (motsA.length === 0 || motsB.length === 0) return false;
    const restants = new Map();
    for (const mot of motsB) restants.set(mot, (restants.get(mot) || 0) + 1);
    let communs = 0;
    for (const mot of motsA) {
      const n = restants.get(mot) || 0;
      if (n > 0) {
        communs += 1;
        restants.set(mot, n - 1);
      }
    }
    return (2 * communs) / (motsA.length + motsB.length) >= 0.5;
  }

  function ajouterMots(texte) {
    // Corriger un texte déjà compté ne doit pas ajouter les mots une deuxième fois.
    if (dernierTexteCompte !== null && estCorrectionDe(texte, dernierTexteCompte)) {
      return;
    }
    const etat = chargerObjectif();
    const empreinte = empreinteTexte(texte);
    if (!etat.textes.includes(empreinte)) {
      etat.textes.push(empreinte);
      if (etat.textes.length > 200) etat.textes = etat.textes.slice(-200);
      etat.mots += compterMots(texte);
      sauverObjectif(etat);
    }
    dernierTexteCompte = texte;
    afficherObjectif();
  }

  function afficherObjectif() {
    const etat = chargerObjectif();
    const mots = etat.mots;
    const restant = Math.max(0, OBJECTIF_MOTS - mots);
    const pourcentage = Math.min(100, Math.round((mots / OBJECTIF_MOTS) * 100));

    objectifCompteur.textContent = `${mots} / ${OBJECTIF_MOTS} mots`;
    barre.style.width = `${pourcentage}%`;
    barreConteneur.setAttribute("aria-valuenow", String(Math.min(mots, OBJECTIF_MOTS)));
    blocObjectif.classList.toggle("atteint", restant === 0);

    if (restant === 0) {
      objectifMessage.textContent = "Objectif atteint. Bravo !";
    } else {
      objectifMessage.textContent = `Encore ${restant} mot${restant > 1 ? "s" : ""} aujourd'hui.`;
    }
  }

  /* ---------- Compteur en direct ---------- */

  function majCompteurDirect() {
    const n = compterMots(textarea.value);
    compteurMots.textContent = `${n} mot${n > 1 ? "s" : ""}`;
  }

  function majEtatValider() {
    const possible = Boolean(cycle && cycle.erreurs.length > 0);
    boutonValider.disabled = verificationEnCours || !possible;
  }

  /* ---------- Affichages des résultats ---------- */

  function afficherVide() {
    zoneResultats.replaceChildren();
    const etat = el("div", "etat vide");
    const rond = el("div", "rond-vide");
    rond.setAttribute("aria-hidden", "true");
    rond.innerHTML =
      '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4.5-1L20 7.5 16.5 4 5 15.5 4 20z"/><path d="M14 6.5l3.5 3.5"/></svg>';
    etat.append(
      rond,
      el("p", "titre-etat", "Vos erreurs apparaîtront ici."),
      el(
        "p",
        "texte-etat",
        "Repérez les erreurs, corrigez votre texte, puis validez vos corrections."
      )
    );
    zoneResultats.append(etat);
  }

  function afficherChargement(message) {
    zoneResultats.replaceChildren();
    const etat = el("div", "etat chargement");
    const roue = el("span", "roue");
    roue.setAttribute("aria-hidden", "true");
    etat.append(roue, el("p", "texte-etat", message || "Lecture de votre texte…"));
    zoneResultats.append(etat);
  }

  function afficherErreur(message) {
    zoneResultats.replaceChildren();
    compteurErreurs.classList.add("cache");
    const etat = el("div", "etat erreur");
    etat.append(
      el("p", "titre-etat", "La vérification a échoué."),
      el("p", "texte-etat", message)
    );
    zoneResultats.append(etat);
  }

  function construireListeErreurs(erreurs) {
    const liste = el("ol", "liste-erreurs");
    erreurs.forEach((erreur, index) => {
      const e = erreur && typeof erreur === "object" ? erreur : {};
      const carte = el("li", "erreur");

      const tete = el("div", "erreur-tete");
      tete.append(el("span", "erreur-numero", String(index + 1)));
      const cleType = typeNormalise(e.type);
      const badge = el(
        "span",
        `badge type-${cleType}`,
        cleType === "autre" ? "Erreur" : TYPES[cleType]
      );
      tete.append(badge);
      carte.append(tete);

      if (e.extrait) {
        carte.append(el("blockquote", "extrait", String(e.extrait)));
      }
      if (e.probleme) {
        const p = el("p", "probleme");
        p.append(el("strong", "", "Le problème : "), document.createTextNode(String(e.probleme)));
        carte.append(p);
      }
      if (e.regle) {
        const p = el("p", "regle");
        p.append(el("strong", "", "Règle à appliquer : "), document.createTextNode(String(e.regle)));
        carte.append(p);
      }
      liste.append(carte);
    });
    return liste;
  }

  function afficherResultats(donnees) {
    const erreurs = Array.isArray(donnees.erreurs) ? donnees.erreurs : [];
    const commentaire =
      typeof donnees.commentaire === "string" ? donnees.commentaire.trim() : "";

    zoneResultats.replaceChildren();
    compteurErreurs.classList.remove("cache");
    compteurErreurs.textContent =
      erreurs.length === 0
        ? "Aucune erreur"
        : `${erreurs.length} erreur${erreurs.length > 1 ? "s" : ""}`;

    if (erreurs.length === 0) {
      const etat = el("div", "etat succes");
      etat.append(
        el("div", "rond-ok", "✓"),
        el("p", "titre-etat", "Aucune erreur repérée."),
        el("p", "texte-etat", "Votre texte semble correct. Continuez comme ça !")
      );
      zoneResultats.append(etat);
    } else {
      zoneResultats.append(construireListeErreurs(erreurs));
      const aide = el(
        "p",
        "rappel",
        "Corrigez votre texte dans la zone d'écriture, puis cliquez sur « Valider mes corrections » pour savoir si vos corrections sont justes."
      );
      zoneResultats.append(aide);
    }

    if (commentaire) {
      const bloc = el("div", "commentaire");
      bloc.append(el("strong", "", "Remarque : "), document.createTextNode(commentaire));
      zoneResultats.append(bloc);
    }
  }

  function afficherValidation(donnees) {
    const resultats = Array.isArray(donnees.resultats) ? donnees.resultats : [];
    const nouvelles = Array.isArray(donnees.nouvelles_erreurs) ? donnees.nouvelles_erreurs : [];
    const verdict = typeof donnees.verdict === "string" ? donnees.verdict.trim() : "";
    const total = Math.max(resultats.length, cycle ? cycle.erreurs.length : 0);
    const bonnes = resultats.filter(
      (r) => normaliserStatut(r && r.statut) === "corrigee"
    ).length;

    zoneResultats.replaceChildren();
    compteurErreurs.classList.remove("cache");
    compteurErreurs.textContent = `${bonnes} / ${total} corrigée${total > 1 ? "s" : ""}`;

    const resume = el("div", "resume-validation");
    resume.append(
      el(
        "p",
        "resume-score",
        total > 0
          ? `${bonnes} / ${total} erreur${total > 1 ? "s" : ""} corrigée${total > 1 ? "s" : ""}`
          : "Aucune erreur à corriger."
      )
    );
    if (verdict) {
      resume.append(el("p", "resume-verdict", verdict));
    }
    zoneResultats.append(resume);

    if (resultats.length > 0) {
      const liste = el("ol", "liste-erreurs");
      resultats.forEach((resultat, index) => {
        const r = resultat && typeof resultat === "object" ? resultat : {};
        const statut = normaliserStatut(r.statut);
        const carte = el("li", `erreur statut-${statut}`);

        const tete = el("div", "erreur-tete");
        tete.append(el("span", "erreur-numero", String(index + 1)));
        tete.append(el("span", `badge statut-badge-${statut}`, STATUTS[statut]));
        carte.append(tete);

        if (r.extrait) {
          carte.append(el("blockquote", "extrait", String(r.extrait)));
        }
        if (r.explication) {
          const p = el("p", "probleme");
          p.append(
            el("strong", "", statut === "corrigee" ? "Pourquoi c'est juste : " : "Ce qui ne va pas : "),
            document.createTextNode(String(r.explication))
          );
          carte.append(p);
        }
        liste.append(carte);
      });
      zoneResultats.append(liste);
    }

    if (nouvelles.length > 0) {
      zoneResultats.append(el("p", "titre-section", "Nouvelles erreurs dans votre texte corrigé"));
      zoneResultats.append(construireListeErreurs(nouvelles));
    }
  }

  /* ---------- Appel direct à OpenRouter ---------- */

  function extraireJson(contenu) {
    let texte = String(contenu || "").trim();
    if (texte.startsWith("```")) {
      texte = texte.includes("\n") ? texte.slice(texte.indexOf("\n") + 1) : texte;
      if (texte.trimEnd().endsWith("```")) {
        texte = texte.trimEnd().slice(0, -3).trimEnd();
      }
    }
    const debut = texte.indexOf("{");
    const fin = texte.lastIndexOf("}");
    if (debut === -1 || fin === -1 || fin < debut) {
      throw new Error("Le modèle n'a pas renvoyé de JSON valide. Réessayez.");
    }
    let resultat;
    try {
      resultat = JSON.parse(texte.slice(debut, fin + 1));
    } catch (_) {
      throw new Error("Le JSON renvoyé par le modèle est invalide. Réessayez.");
    }
    if (!resultat || typeof resultat !== "object" || Array.isArray(resultat)) {
      throw new Error("Réponse inattendue du modèle. Réessayez.");
    }
    return resultat;
  }

  async function appelerModele(messages, cle) {
    let reponse;
    try {
      reponse = await fetch(API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${cle}`,
          "Content-Type": "application/json",
          "HTTP-Referer": window.location.origin,
          "X-Title": "Plume - Correcteur francais",
        },
        body: JSON.stringify({
          model: MODELE,
          temperature: 0,
          reasoning: { effort: "low" },
          messages,
        }),
      });
    } catch (_) {
      throw new Error("Impossible de joindre OpenRouter. Vérifiez votre connexion Internet.");
    }

    let donnees = null;
    try {
      donnees = await reponse.json();
    } catch (_) {
      donnees = null;
    }

    if (!reponse.ok) {
      if (reponse.status === 401) {
        throw new Error("Clé API refusée. Ouvrez « Clé API » pour vérifier ou remplacer votre clé.");
      }
      if (reponse.status === 402) {
        throw new Error("Votre compte OpenRouter n'a pas assez de crédits pour cette requête.");
      }
      if (reponse.status === 429) {
        throw new Error("Trop de requêtes. Attendez un instant, puis réessayez.");
      }
      const detail =
        (donnees && donnees.error && donnees.error.message) ||
        `Erreur OpenRouter (${reponse.status}).`;
      throw new Error(String(detail));
    }

    const contenu =
      donnees &&
      donnees.choices &&
      donnees.choices[0] &&
      donnees.choices[0].message &&
      donnees.choices[0].message.content;
    if (typeof contenu !== "string") {
      throw new Error("Réponse inattendue d'OpenRouter.");
    }
    return extraireJson(contenu);
  }

  function demanderCorrection(texte, cle) {
    return appelerModele(
      [
        { role: "system", content: PROMPT_SYSTEME },
        { role: "user", content: texte },
      ],
      cle
    );
  }

  function demanderValidation(etatCycle, texteCorrige, cle) {
    const listeErreurs = etatCycle.erreurs
      .map((e, i) => {
        const erreur = e && typeof e === "object" ? e : {};
        return `${i + 1}. [${erreur.type || "erreur"}] « ${erreur.extrait || ""} » — ${erreur.probleme || ""}`;
      })
      .join("\n");
    const contenu =
      "TEXTE ORIGINAL :\n" +
      etatCycle.texteOriginal +
      "\n\nERREURS REPÉRÉES DANS LE TEXTE ORIGINAL :\n" +
      listeErreurs +
      "\n\nTEXTE CORRIGÉ PAR L'APPRENANT :\n" +
      texteCorrige;
    return appelerModele(
      [
        { role: "system", content: PROMPT_VALIDATION },
        { role: "user", content: contenu },
      ],
      cle
    );
  }

  /* ---------- Vérification des erreurs ---------- */

  async function verifier() {
    if (verificationEnCours) return;
    const texte = textarea.value.trim();
    if (!texte) {
      afficherErreur("Écrivez d'abord un texte en français.");
      textarea.focus();
      return;
    }

    const cle = chargerCle();
    if (!cle) {
      afficherErreur("Ajoutez votre clé API OpenRouter pour vérifier votre texte.");
      ouvrirPanneauCle();
      return;
    }

    verificationEnCours = true;
    boutonVerifier.disabled = true;
    boutonVerifier.textContent = "Analyse en cours…";
    majEtatValider();
    compteurErreurs.classList.add("cache");
    afficherChargement("Lecture de votre texte…");

    try {
      const resultat = await demanderCorrection(texte, cle);
      cycle = { texteOriginal: texte, erreurs: Array.isArray(resultat.erreurs) ? resultat.erreurs : [] };
      afficherResultats(resultat);
      ajouterMots(texte);
    } catch (e) {
      const message =
        e instanceof Error && e.message
          ? e.message
          : "La vérification a échoué. Réessayez.";
      afficherErreur(message);
    } finally {
      verificationEnCours = false;
      boutonVerifier.disabled = false;
      boutonVerifier.textContent = "Repérer mes erreurs";
      majEtatValider();
    }
  }

  /* ---------- Validation des corrections ---------- */

  async function valider() {
    if (verificationEnCours) return;
    if (!cycle || cycle.erreurs.length === 0) {
      afficherErreur("Repérez d'abord les erreurs de votre texte, puis corrigez-les.");
      return;
    }
    const texte = textarea.value.trim();
    if (!texte) {
      afficherErreur("Votre texte est vide. Réécrivez votre texte corrigé, puis validez.");
      textarea.focus();
      return;
    }
    const cle = chargerCle();
    if (!cle) {
      afficherErreur("Ajoutez votre clé API OpenRouter pour valider vos corrections.");
      ouvrirPanneauCle();
      return;
    }

    verificationEnCours = true;
    boutonVerifier.disabled = true;
    boutonValider.disabled = true;
    boutonValider.textContent = "Vérification…";
    afficherChargement("Vérification de vos corrections…");

    try {
      const resultat = await demanderValidation(cycle, texte, cle);
      afficherValidation(resultat);
    } catch (e) {
      const message =
        e instanceof Error && e.message
          ? e.message
          : "La validation a échoué. Réessayez.";
      afficherErreur(message);
    } finally {
      verificationEnCours = false;
      boutonVerifier.disabled = false;
      boutonValider.textContent = "Valider mes corrections";
      majEtatValider();
    }
  }

  /* ---------- Événements ---------- */

  textarea.addEventListener("input", majCompteurDirect);

  textarea.addEventListener("keydown", (evenement) => {
    if ((evenement.ctrlKey || evenement.metaKey) && evenement.key === "Enter") {
      evenement.preventDefault();
      verifier();
    }
  });

  boutonVerifier.addEventListener("click", verifier);
  boutonValider.addEventListener("click", valider);

  boutonEffacer.addEventListener("click", () => {
    textarea.value = "";
    cycle = null;
    dernierTexteCompte = null;
    majCompteurDirect();
    compteurErreurs.classList.add("cache");
    afficherVide();
    majEtatValider();
    textarea.focus();
  });

  boutonCle.addEventListener("click", () => {
    if (panneauCle.classList.contains("cache")) {
      ouvrirPanneauCle();
    } else {
      fermerPanneauCle();
    }
  });

  boutonFermerCle.addEventListener("click", fermerPanneauCle);

  formulaireCle.addEventListener("submit", (evenement) => {
    evenement.preventDefault();
    const cle = champCle.value.trim();
    if (cle.length < 20 || !cle.startsWith("sk-or-")) {
      afficherMessageCle(
        "Cette clé ne ressemble pas à une clé OpenRouter. Elle commence par « sk-or- ». Collez la clé complète.",
        "erreur"
      );
      champCle.focus();
      return;
    }
    if (!enregistrerCle(cle)) {
      afficherMessageCle(
        "Le navigateur bloque le stockage local. Autorisez le stockage ou quittez la navigation privée.",
        "erreur"
      );
      return;
    }
    champCle.value = "";
    majBoutonCle();
    afficherMessageCle("Clé enregistrée sur cet appareil.", "ok");
    setTimeout(() => {
      if (messageCle.textContent === "Clé enregistrée sur cet appareil.") {
        fermerPanneauCle();
      }
    }, 1400);
  });

  boutonSupprimerCle.addEventListener("click", () => {
    effacerCle();
    majBoutonCle();
    champCle.placeholder = "sk-or-v1-…";
    afficherMessageCle("Clé supprimée de cet appareil.", "ok");
  });

  /* ---------- Démarrage ---------- */

  majCompteurDirect();
  afficherObjectif();
  majBoutonCle();
  majEtatValider();
  if (!chargerCle()) {
    ouvrirPanneauCle();
  }
})();
