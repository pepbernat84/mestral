/**
 * src/services/rubrics/default-templates.ts
 * Banc de Rúbriques Model Oficials (LOMLOE / Illes Balears)
 * 13 Plantilles Pedagògiques preconfigurades per a Primària i Secundària
 */

import { RubricTemplate } from '../../types/models';

export const DEFAULT_RUBRIC_TEMPLATES: RubricTemplate[] = [
  {
    "id": "tmpl-comp-general",
    "title": "Competencial Primària (General)",
    "category": "COMPETENCIAL",
    "description": "Rúbrica base per a activitats competencials: Comprensió, Aplicació procedimental i Autonomia/Ordre.",
    "isDefault": true,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "criteria": [
      {
        "id": "crit-comp-1",
        "title": "Comprensió dels conceptes clau",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Demostra un domini complet, precís i profund dels conceptes clau."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Comprèn els conceptes principals amb pocs errors menors."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Comprèn els conceptes bàsics amb suport o guia."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Presenta dificultats significatives en la comprensió essencial."
          }
        ]
      },
      {
        "id": "crit-comp-2",
        "title": "Aplicació pràctica i procediments",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Aplica els procediments de manera autònoma, eficient i creativa."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Aplica els procediments correctament amb supervisió mínima."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Segueix procediments guiats pas a pas amb certa lentitud."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "No assoleix l'aplicació pràctica ni la resolució bàsica."
          }
        ]
      },
      {
        "id": "crit-comp-3",
        "title": "Ordre, netedat i autonomia",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Treball impecable, net, ben estructurat i lliurat en el termini."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Bona presentació general i cura dels materials utilitzats."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Presentació acceptable encara que millorable en ordre i netedat."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Treball descurat, incomplet o fora de termini."
          }
        ]
      }
    ]
  },
  {
    "id": "tmpl-oral-presentation",
    "title": "Presentació Oral i Expressió en Públic",
    "category": "ORAL",
    "description": "Avaluació de la comunicació oral: to de veu, estructura discursiva i llenguatge corporal.",
    "isDefault": true,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "criteria": [
      {
        "id": "crit-oral-1",
        "title": "Vocalització, volum i ritme",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Veu clara, entenedora, amb entonació expressiva i ritme adequat."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Bona vocalització i to audible durant tota l'exposició."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "To de veu baix o ritme massa ràpid; s'entén amb cert esforç."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Inaudible, molt monòton o incomprensible."
          }
        ]
      },
      {
        "id": "crit-oral-2",
        "title": "Estructura i contingut de l'exposició",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Introducció, desenvolupament i conclusió ben definits amb arguments sòlids."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Discurs ben estructurat i contingut ben explicat."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Estructura confusa o salta entre idees sense fil conductor clar."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Manca d'estructura i contingut molt insuficient."
          }
        ]
      },
      {
        "id": "crit-oral-3",
        "title": "Contacte visual i llenguatge no verbal",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Mira a tota la classe, postura relaxada i gestualitat natural."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Manté contacte visual freqüent i bona presència escènica."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Mira fixament el guió o només a un punt de l'aula."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Llegeix tot el text d'esquena o no mira els oients."
          }
        ]
      }
    ]
  },
  {
    "id": "tmpl-cooperative-work",
    "title": "Treball Cooperatiu i en Equip",
    "category": "COOP",
    "description": "Avaluació del treball en equip: participació, respecte mutu i responsabilitat en el rol assignat.",
    "isDefault": true,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "criteria": [
      {
        "id": "crit-coop-1",
        "title": "Participació activa i aportació d'idees",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Aporta idees constructives constantment i anima els companys."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Participa de forma regular i s'involucra en les decisions del grup."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Participa només quan se li demana directament."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Passiu/va o es desentén de les tasques del grup."
          }
        ]
      },
      {
        "id": "crit-coop-2",
        "title": "Respecte i escolta activa",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Escolta amb atenció, respecta els torns de paraula i ajuda a resoldre dubtes."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Mostra una actitud respectuosa i dialogant."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "A vegades interromp o costa acceptar altres opinions."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Genera conflictes o no respecta els companys."
          }
        ]
      },
      {
        "id": "crit-coop-3",
        "title": "Responsabilitat en el rol i lliurament",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Compleix el seu rol a la perfecció i ajuda els altres si cal."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Acaba la seva part assignada correctament i a temps."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Acaba la feina tard o amb requeriments constants de supervisió."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "No lliura la seva part i perjudica el grup."
          }
        ]
      }
    ]
  },
  {
    "id": "tmpl-research-project",
    "title": "Projecte d'Investigació & Medi",
    "category": "PROJECTES",
    "description": "Recerca documental, mètode científic, maqueta o suport visual i conclusions.",
    "isDefault": true,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "criteria": [
      {
        "id": "crit-proj-1",
        "title": "Recerca i contrast d'informació",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Utilitza fonts variades i fiables, sintetitzant la informació amb rigor."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Bona cerca d'informació i comprensió del tema investigat."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Còpia fragments sense sintetitzar gaire."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Informació molt pobra, inexacta o no contrastada."
          }
        ]
      },
      {
        "id": "crit-proj-2",
        "title": "Suport visual, mural o maqueta",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Creatiu, visualment atractiu, clar i ben explicatiu."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Bona elaboració del suport amb contingut correcte."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Suport bàsic amb algunes mancances estètiques."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Suport incomplet, descurat o inexistent."
          }
        ]
      },
      {
        "id": "crit-proj-3",
        "title": "Conclusions i reflexió crítica",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Extreu conclusions personals sòlides i proposa aplicacions reals."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Conclusions clares i ben argumentades."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Repeteix dades sense aprofundir en les conclusions."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Sense conclusions ni reflexió."
          }
        ]
      }
    ]
  },
  {
    "id": "tmpl-written-expression",
    "title": "Expressió Escrita & Redacció (Català/Castellà)",
    "category": "LLENGUA",
    "description": "Cohesió del text, riquesa de vocabulari, correcció ortogràfica i sintàctica.",
    "isDefault": true,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "criteria": [
      {
        "id": "crit-esc-1",
        "title": "Estructura i coherència textual",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Paràgrafs ben diferenciats, connectors variats i fil conductor impecable."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Text ben organitzat amb connectors adequats."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Paràgrafs poc definits o salts bruscos en el text."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Manca de coherència i estructura."
          }
        ]
      },
      {
        "id": "crit-esc-2",
        "title": "Riquesa de vocabulari i estil",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Vocabulari ric, precís, variat i d'acord amb el tipus de text."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Bona elecció de paraules amb poques repeticions."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Vocabulari bàsic i recurrent."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Vocabulari molt limitat i inadequat."
          }
        ]
      },
      {
        "id": "crit-esc-3",
        "title": "Ortografia, accentuació i puntuació",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Sense faltes o amb un màxim d'1 falta menor. Puntuació excel·lent."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Molt poques faltes (2-3) que no dificulten la lectura."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Errors ortogràfics freqüents (4-6) i signes de puntuació millorables."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Nombre molt elevat d'errors que dificulta la comprensió."
          }
        ]
      }
    ]
  },
  {
    "id": "tmpl-math-problem-solving",
    "title": "Resolució de Problemes Matemàtics",
    "category": "MATES",
    "description": "Comprensió de l'enunciat, selecció d'estratègies, càlcul i justificació de la resposta.",
    "isDefault": true,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "criteria": [
      {
        "id": "crit-mat-1",
        "title": "Comprensió de la situació i dades",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Identifica clarament les dades essencials i l'objectiu del problema."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Identifica la majoria de dades correctament."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Confon algunes dades secundàries."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "No comprèn la pregunta ni les dades del problema."
          }
        ]
      },
      {
        "id": "crit-mat-2",
        "title": "Estratègia de resolució i procediment",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Planteja una estratègia lògica, eficient i ben documentada pas a pas."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Planteja una estratègia correcta."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Segueix un procediment incomplet o poc clar."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Procediment erroni o sense sentit matemàtic."
          }
        ]
      },
      {
        "id": "crit-mat-3",
        "title": "Exactitud del càlcul i resposta expressada",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Càlculs impecables i resposta final redactada amb les unitats correctes."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Càlculs correctes amb resposta indicada."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Error menor de càlcul tot i tenir l'estratègia correcta."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Errors greus de càlcul i sense resposta vàlida."
          }
        ]
      }
    ]
  },
  {
    "id": "tmpl-foreign-language-speaking",
    "title": "English / Foreign Language: Speaking & Interaction",
    "category": "LLENGUA",
    "description": "Oral fluency, pronunciation, grammar structures and active communicative interaction.",
    "isDefault": true,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "criteria": [
      {
        "id": "crit-eng-1",
        "title": "Fluency & Pronunciation",
        "weight": 1,
        "levels": [
          {
            "title": "Excellent (4p)",
            "points": 4,
            "description": "Speaks clearly with natural rhythm and accurate pronunciation."
          },
          {
            "title": "Good (3p)",
            "points": 3,
            "description": "Speaks well with occasional hesitation."
          },
          {
            "title": "Satisfactory (2p)",
            "points": 2,
            "description": "Understood with some effort; frequent pauses."
          },
          {
            "title": "Needs Work (1p)",
            "points": 1,
            "description": "Difficult to understand due to severe pronunciation issues."
          }
        ]
      },
      {
        "id": "crit-eng-2",
        "title": "Vocabulary & Sentence Structures",
        "weight": 1,
        "levels": [
          {
            "title": "Excellent (4p)",
            "points": 4,
            "description": "Uses rich vocabulary and accurate grammar structures for the level."
          },
          {
            "title": "Good (3p)",
            "points": 3,
            "description": "Appropriate vocabulary with minor grammatical slips."
          },
          {
            "title": "Satisfactory (2p)",
            "points": 2,
            "description": "Basic and repetitive vocabulary."
          },
          {
            "title": "Needs Work (1p)",
            "points": 1,
            "description": "Very limited vocabulary preventing communication."
          }
        ]
      },
      {
        "id": "crit-eng-3",
        "title": "Interaction & Responsiveness",
        "weight": 1,
        "levels": [
          {
            "title": "Excellent (4p)",
            "points": 4,
            "description": "Answers questions naturally, asks follow-ups, keeps conversation going."
          },
          {
            "title": "Good (3p)",
            "points": 3,
            "description": "Responds properly to questions."
          },
          {
            "title": "Satisfactory (2p)",
            "points": 2,
            "description": "Responds with single words or needs repeating."
          },
          {
            "title": "Needs Work (1p)",
            "points": 1,
            "description": "Does not respond or interact."
          }
        ]
      }
    ]
  },
  {
    "id": "tmpl-arts-creativity",
    "title": "Educació Artística, Plàstica & Creativitat",
    "category": "ARTS",
    "description": "Domini de la tècnica artística, creativitat, originalitat i cura dels materials.",
    "isDefault": true,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "criteria": [
      {
        "id": "crit-art-1",
        "title": "Aplicació de la tècnica i procediment",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Domini precís dels materials, pinzellades, proporcions o retallats."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Aplica la tècnica correctament."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Aplica la tècnica amb certes dificultats de precisió."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "No aplica la tècnica explicada."
          }
        ]
      },
      {
        "id": "crit-art-2",
        "title": "Creativitat i expressivitat personal",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Proposta molt original, innovadora i expressiva que va més enllà del model."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Aporta detalls propis i creatius a l'obra."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Còpia literal del model sense aportacions personals."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Manca d'interès o expressivitat."
          }
        ]
      },
      {
        "id": "crit-art-3",
        "title": "Hàbits de cura de materials i netedat",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Espai i materials sempre impecables, recollits i nets en acabar."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Té cura del material i neteja el seu espai."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Deixa materials bruts o necessita recordatoris."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Descurat o malmet els materials de l'aula."
          }
        ]
      }
    ]
  },
  {
    "id": "tmpl-digital-content",
    "title": "Creació de Contingut Digital (Vídeo, Pòster o Podcast)",
    "category": "PROJECTES",
    "description": "Avaluació de produccions digitals i multimèdia: rigor del contingut, disseny, accessibilitat i ús ètic de fonts.",
    "isDefault": true,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "criteria": [
      {
        "id": "crit-dig-1",
        "title": "Qualitat, rigor i síntesi de la informació",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Informació contrastada, rigorosa i molt ben sintetitzada sense copiar literalment."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Bona selecció de la informació amb contingut correcte i ben explicat."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Contingut acceptable però amb poca síntesi o dades superficials."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Informació errònia, desorganitzada o copiada literalment de la xarxa."
          }
        ]
      },
      {
        "id": "crit-dig-2",
        "title": "Disseny visual, contrast i accessibilitat",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Composició visual impecable, contrast adequat, tipografies llegibles i/o àudio nítid i equilibrat."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Disseny clar i atractiu que facilita la comprensió del missatge."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Disseny sobrecarregat, elements desalineats o àudio de baixa qualitat."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Molt descurat, il·legible, inaudible o caòtic."
          }
        ]
      },
      {
        "id": "crit-dig-3",
        "title": "Cura de les fonts i ús ètic digital",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Cita correctament totes les fonts d'informació i utilitza imatges o músiques lliures de drets."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Cita la majoria de fonts utilitzades de manera adequada."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Només cita alguna font o utilitza recursos sense indicar-ne la procedència."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "No cita cap font ni respecta l'autoria dels materials externs."
          }
        ]
      },
      {
        "id": "crit-dig-4",
        "title": "Originalitat i capacitat comunicativa",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Format innovador, captivador i amb un estil comunicatiu molt eficaç."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Bona comunicació del missatge amb recursos visuals o narratius variats."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Format convencional amb poc impacte comunicatiu."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Manca d'interès, sense voluntat de comunicar."
          }
        ]
      }
    ]
  },
  {
    "id": "tmpl-learning-portfolio",
    "title": "Portafoli d'Aprenentatge & Quadern de l'Alumne",
    "category": "COMPETENCIAL",
    "description": "Avaluació formativa del seguiment diari: organització, aprofitament del feedback, reflexió i polidesa.",
    "isDefault": true,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "criteria": [
      {
        "id": "crit-port-1",
        "title": "Completitud de les tasques i ordre cronològic",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Totes les activitats realitzades al dia, amb dates clares, títols i ordre impecable."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Activitats al dia amb un bon ordre general."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Manca alguna tasca puntual o presenta cert desordre temporal."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Molt incomplet, falten moltes tasques essencials i presenta gran desordre."
          }
        ]
      },
      {
        "id": "crit-port-2",
        "title": "Aprofitament del feedback i correcció d'errors",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Corregeix de forma autònoma i reflexiva tots els errors assenyalats pel docent."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Realitza les correccions indicades de manera habitual."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Corregeix només quan se li demana expressament o de manera parcial."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "No incorpora les correccions ni aprèn dels errors detectats."
          }
        ]
      },
      {
        "id": "crit-port-3",
        "title": "Metacognició i reflexió sobre l'aprenentatge",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Inclou reflexions personals profundes sobre què ha après, dificultats superades i millores."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Afegeix reflexions i valoracions de les pròpies tasques."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Reflexions molt breus o només descriptives de la feina feta."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Sense cap apartat de reflexió ni autoavaluació."
          }
        ]
      },
      {
        "id": "crit-port-4",
        "title": "Cura en la presentació i polidesa",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Lletra clara, marges respectats, netedat màxima i destacats visuals eficaços."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Presentació polida i fàcilment llegible."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Presentació acceptable amb taques puntuals o marges irregulars."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Molt brut, arrugat, il·legible o trencat."
          }
        ]
      }
    ]
  },
  {
    "id": "tmpl-debate-critical-thinking",
    "title": "Debat Reglat & Pensament Crític",
    "category": "ORAL",
    "description": "Argumentació sòlida basada en evidències, contraargumentació, respecte al torn de paraula i assertivitat.",
    "isDefault": true,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "criteria": [
      {
        "id": "crit-deb-1",
        "title": "Fonamentació dels arguments",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Arguments sòlids, ben raonats i avalats per dades, fets o evidències contrastades."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Bona argumentació amb justificacions pertinents."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Arguments basats només en opinions personals sense suport de dades."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Arguments inconsistents, contradictoris o sense sentit."
          }
        ]
      },
      {
        "id": "crit-deb-2",
        "title": "Escolta activa i contraargumentació",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Escolta amb màxima atenció la postura contrària i refuta de forma àgil, pertinent i elegant."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Respon als arguments dels contrincants amb coherència."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Li costa respondre al que diuen els altres i repeteix els seus propis punts."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "No escolta o ignora completament el discurs dels altres."
          }
        ]
      },
      {
        "id": "crit-deb-3",
        "title": "Torn de paraula, assertivitat i respecte",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Respecta rigorosament el temps i torns, manté un to tranquil, educat i respectuós en tot moment."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "To respectuós i respecte als torns de paraula."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Interromp puntualment o mostra impaciència quan parlen els altres."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Falta al respecte, alça la veu o desqualifica personalment els companys."
          }
        ]
      },
      {
        "id": "crit-deb-4",
        "title": "Registre formal i riquesa lèxica",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Vocabulari ric i precís, connectors d'oposició variats i expressió no verbal molt convincent."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Registre formal adequat i bona fluïdesa verbal."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Registre col·loquial recurrent durant el debat."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Llenguatge inadequat o incomprensible."
          }
        ]
      }
    ]
  },
  {
    "id": "tmpl-coop-self-evaluation",
    "title": "Autoavaluació & Coavaluació de l'Equip Cooperatiu",
    "category": "COOP",
    "description": "Rúbrica per a l'avaluació compartida: responsabilitat en el rol, clima de convivència i cohesió d'equip.",
    "isDefault": true,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "criteria": [
      {
        "id": "crit-auto-1",
        "title": "Assumpció del rol i tasques individuals",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "He complert amb entusiasme les funcions del meu rol i he acabat la meva part a temps."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "He fet la meva feina del rol correctament i a temps."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "M'ha costat centrar-me en el meu rol i he necessitat ajuda dels companys."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "No he complert les tasques que em tocaven i he perjudicat el grup."
          }
        ]
      },
      {
        "id": "crit-auto-2",
        "title": "Aportació a la convivència i suport mutu",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "He ajudat els companys quan s'han encallat, he escoltat tothom i he fomentat el bon clima."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "M'he mostrat disponible i he tingut una actitud positiva amb el grup."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "A vegades m'he distret o he protestat davant les dificultats."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "He generat malestar o no he volgut col·laborar amb els membres de l'equip."
          }
        ]
      },
      {
        "id": "crit-auto-3",
        "title": "Gestió del temps i concentració",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Hem aprofitat cada minut de classe treballant de forma autònoma i silenciosa."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Hem treballat a bon ritme la major part de la sessió."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Ens hem encallat o distret amb facilitat, anant justos de temps."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "No hem aprofitat les sessions i hem deixat la feina per acabar."
          }
        ]
      },
      {
        "id": "crit-auto-4",
        "title": "Qualitat del producte comú",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "El resultat final reflecteix la feina i aportació de tots els membres per igual."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Bona feina conjunta amb petites diferències d'aportació."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Un o dos membres han hagut de fer la feina dels altres per acabar."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Feina mal coordinada, inconnexa o sense integrar."
          }
        ]
      }
    ]
  },
  {
    "id": "tmpl-physical-education-fairplay",
    "title": "Educació Física: Participació Activa & Joc Net (Fair Play)",
    "category": "COMPETENCIAL",
    "description": "Avaluació en Educació Física: respecte per les normes, cooperació en activitats motrius, esforç i superació personal.",
    "isDefault": true,
    "createdAt": "2026-01-01T00:00:00.000Z",
    "updatedAt": "2026-01-01T00:00:00.000Z",
    "criteria": [
      {
        "id": "crit-ef-1",
        "title": "Joc net i respecte a les normes i rivals",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Accepta el resultat amb esportivitat, respecta rigorosament les regles i felicita els companys i rivals."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Juga net i respecta les regles habitualment."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Protesta davant decisions o regles i li costa acceptar la derrota."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Fa trampes, és agressiu o genera conflictes durant el joc."
          }
        ]
      },
      {
        "id": "crit-ef-2",
        "title": "Participació activa, esforç i superació",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Participa amb màxima motivació, esforç constant i voluntat de superació personal."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Bona implicació i esforç durant les sessions."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Participa amb passivitat o només en els jocs que li agraden."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Es nega a participar o abandona l'activitat sense motiu justificat."
          }
        ]
      },
      {
        "id": "crit-ef-3",
        "title": "Cooperació i treball en equip motriu",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Passa la pilota/recurs a tots els companys sense discriminar i anima els que tenen dificultats."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Col·labora positivament amb l'equip assignat."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Juga de forma individualista sense comptar amb alguns companys."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Exclou companys o no col·labora en els jocs col·lectius."
          }
        ]
      },
      {
        "id": "crit-ef-4",
        "title": "Hàbits d'higiene, seguretat i cura del material",
        "weight": 1,
        "levels": [
          {
            "title": "Excel·lent (4p)",
            "points": 4,
            "description": "Porta roba i calçat esportiu adequats, recull i té cura del material, i respecta les mesures de seguretat."
          },
          {
            "title": "Notable (3p)",
            "points": 3,
            "description": "Té cura del material i compleix les normes de seguretat."
          },
          {
            "title": "Satisfactori (2p)",
            "points": 2,
            "description": "Necessita recordatoris freqüents sobre la seguretat o el material."
          },
          {
            "title": "No Assolit (1p)",
            "points": 1,
            "description": "Malmet el material o té conductes temeràries."
          }
        ]
      }
    ]
  }
];
