// Eigene, handgepflegte Liste größerer Städte (Name;Alternativnamen|Land|Breite|Länge), Genauigkeit ~0,05°.
// Reicht für die Entfernungsbänder des Abgleichs (40/120/300 km). Fehlt eine Stadt, zählt nur das Land.
const RAW = `Berlin|DE|52.52|13.40
Hamburg|DE|53.55|9.99
München;Munich;Muenchen|DE|48.14|11.58
Köln;Cologne;Koeln|DE|50.94|6.96
Frankfurt am Main;Frankfurt|DE|50.11|8.68
Stuttgart|DE|48.78|9.18
Düsseldorf;Dusseldorf|DE|51.23|6.78
Leipzig|DE|51.34|12.37
Dortmund|DE|51.51|7.47
Essen|DE|51.46|7.01
Bremen|DE|53.08|8.80
Dresden|DE|51.05|13.74
Hannover;Hanover|DE|52.37|9.73
Nürnberg;Nuremberg|DE|49.45|11.08
Duisburg|DE|51.43|6.76
Bochum|DE|51.48|7.22
Wuppertal|DE|51.26|7.15
Bielefeld|DE|52.02|8.53
Bonn|DE|50.74|7.10
Münster;Munster|DE|51.96|7.63
Mannheim|DE|49.49|8.47
Karlsruhe|DE|49.01|8.40
Augsburg|DE|48.37|10.90
Wiesbaden|DE|50.08|8.24
Mönchengladbach|DE|51.19|6.44
Kiel|DE|54.32|10.14
Freiburg im Breisgau;Freiburg|DE|48.00|7.84
Rostock|DE|54.09|12.10
Mainz|DE|50.00|8.27
Kassel|DE|51.31|9.48
Erfurt|DE|50.98|11.03
Magdeburg|DE|52.13|11.62
Potsdam|DE|52.39|13.06
Saarbrücken|DE|49.24|6.99
Regensburg|DE|49.01|12.10
Würzburg|DE|49.79|9.95
Heidelberg|DE|49.40|8.69
Ulm|DE|48.40|9.99
Göttingen|DE|51.54|9.93
Osnabrück|DE|52.28|8.05
Aachen|DE|50.78|6.08
Braunschweig|DE|52.27|10.52
Lübeck|DE|53.87|10.69
Chemnitz|DE|50.83|12.92
Halle (Saale);Halle|DE|51.48|11.97
Offenburg|DE|48.47|7.94
Konstanz|DE|47.66|9.18
Trier|DE|49.75|6.64
Oldenburg|DE|53.14|8.21
Jena|DE|50.93|11.59
Ingolstadt|DE|48.77|11.43
Passau|DE|48.57|13.43
Flensburg|DE|54.78|9.44
Schwerin|DE|53.63|11.40
Wien;Vienna|AT|48.21|16.37
Graz|AT|47.07|15.44
Linz|AT|48.31|14.29
Salzburg|AT|47.81|13.06
Innsbruck|AT|47.27|11.40
Klagenfurt|AT|46.62|14.31
Zürich;Zurich|CH|47.38|8.54
Genf;Geneva;Genève|CH|46.20|6.14
Basel|CH|47.56|7.59
Bern|CH|46.95|7.45
Lausanne|CH|46.52|6.63
Luzern;Lucerne|CH|47.05|8.31
St. Gallen|CH|47.42|9.37
Lugano|CH|46.00|8.95
Vaduz|LI|47.14|9.52
Luxemburg;Luxembourg|LU|49.61|6.13
Amsterdam|NL|52.37|4.90
Rotterdam|NL|51.92|4.48
Den Haag;The Hague|NL|52.08|4.30
Utrecht|NL|52.09|5.12
Eindhoven|NL|51.44|5.47
Groningen|NL|53.22|6.57
Maastricht|NL|50.85|5.69
Nijmegen|NL|51.84|5.86
Brüssel;Brussels;Bruxelles|BE|50.85|4.35
Antwerpen;Antwerp|BE|51.22|4.40
Gent;Ghent|BE|51.05|3.72
Lüttich;Liège;Liege|BE|50.63|5.57
Brügge;Bruges;Brugge|BE|51.21|3.22
Leuven|BE|50.88|4.70
Paris|FR|48.86|2.35
Marseille|FR|43.30|5.37
Lyon|FR|45.76|4.84
Toulouse|FR|43.60|1.44
Nizza;Nice|FR|43.70|7.27
Nantes|FR|47.22|-1.55
Straßburg;Strasbourg|FR|48.57|7.75
Montpellier|FR|43.61|3.88
Bordeaux|FR|44.84|-0.58
Lille|FR|50.63|3.06
Rennes|FR|48.11|-1.68
Grenoble|FR|45.19|5.72
Dijon|FR|47.32|5.04
Rouen|FR|49.44|1.10
Brest|FR|48.39|-4.49
Clermont-Ferrand|FR|45.78|3.09
Tours|FR|47.39|0.69
Metz|FR|49.12|6.18
Mülhausen;Mulhouse|FR|47.75|7.34
Perpignan|FR|42.70|2.90
Ajaccio|FR|41.93|8.74
London|GB|51.51|-0.13
Manchester|GB|53.48|-2.24
Birmingham|GB|52.49|-1.89
Leeds|GB|53.80|-1.55
Glasgow|GB|55.86|-4.25
Edinburgh|GB|55.95|-3.19
Liverpool|GB|53.41|-2.98
Bristol|GB|51.45|-2.59
Sheffield|GB|53.38|-1.47
Newcastle upon Tyne;Newcastle|GB|54.98|-1.61
Nottingham|GB|52.95|-1.15
Cardiff|GB|51.48|-3.18
Belfast|GB|54.60|-5.93
Brighton|GB|50.82|-0.14
Leicester|GB|52.64|-1.13
Southampton|GB|50.90|-1.40
Oxford|GB|51.75|-1.26
Cambridge|GB|52.21|0.12
Aberdeen|GB|57.15|-2.09
Plymouth|GB|50.38|-4.14
Norwich|GB|52.63|1.30
Dublin|IE|53.35|-6.26
Cork|IE|51.90|-8.47
Galway|IE|53.27|-9.05
Limerick|IE|52.66|-8.63
Madrid|ES|40.42|-3.70
Barcelona|ES|41.39|2.17
Valencia|ES|39.47|-0.38
Sevilla;Seville|ES|37.39|-5.99
Saragossa;Zaragoza|ES|41.65|-0.88
Málaga;Malaga|ES|36.72|-4.42
Bilbao|ES|43.26|-2.93
Palma|ES|39.57|2.65
Las Palmas de Gran Canaria;Las Palmas|ES|28.12|-15.44
Santa Cruz de Tenerife|ES|28.46|-16.25
Alicante|ES|38.35|-0.48
Murcia|ES|37.99|-1.13
Valladolid|ES|41.65|-4.72
Granada|ES|37.18|-3.60
A Coruña;La Coruña|ES|43.36|-8.41
Vigo|ES|42.24|-8.72
Córdoba|ES|37.89|-4.78
San Sebastián;Donostia|ES|43.32|-1.98
Pamplona|ES|42.81|-1.64
Oviedo|ES|43.36|-5.85
Santander|ES|43.46|-3.81
Salamanca|ES|40.97|-5.66
Girona|ES|41.98|2.82
Tarragona|ES|41.12|1.25
Ibiza|ES|38.91|1.43
Lissabon;Lisbon;Lisboa|PT|38.72|-9.14
Porto|PT|41.15|-8.61
Braga|PT|41.55|-8.42
Coimbra|PT|40.21|-8.43
Faro|PT|37.02|-7.93
Funchal|PT|32.65|-16.91
Rom;Rome;Roma|IT|41.90|12.50
Mailand;Milan;Milano|IT|45.46|9.19
Neapel;Naples;Napoli|IT|40.85|14.27
Turin;Torino|IT|45.07|7.69
Palermo|IT|38.12|13.36
Genua;Genoa;Genova|IT|44.41|8.93
Bologna|IT|44.49|11.34
Florenz;Florence;Firenze|IT|43.77|11.26
Bari|IT|41.12|16.87
Catania|IT|37.50|15.09
Venedig;Venice;Venezia|IT|45.44|12.32
Verona|IT|45.44|10.99
Padua;Padova|IT|45.41|11.88
Triest;Trieste|IT|45.65|13.78
Cagliari|IT|39.22|9.11
Bozen;Bolzano|IT|46.50|11.35
Pisa|IT|43.72|10.40
Perugia|IT|43.11|12.39
Valletta|MT|35.90|14.51
Athen;Athens|GR|37.98|23.73
Thessaloniki|GR|40.64|22.94
Patras|GR|38.25|21.73
Heraklion|GR|35.34|25.13
Nikosia;Nicosia|CY|35.17|33.36
Limassol|CY|34.68|33.04
Kopenhagen;Copenhagen|DK|55.68|12.57
Aarhus|DK|56.16|10.20
Odense|DK|55.40|10.39
Aalborg|DK|57.05|9.92
Stockholm|SE|59.33|18.07
Göteborg;Gothenburg|SE|57.71|11.97
Malmö;Malmo|SE|55.60|13.00
Uppsala|SE|59.86|17.64
Linköping|SE|58.41|15.62
Umeå|SE|63.83|20.26
Oslo|NO|59.91|10.75
Bergen|NO|60.39|5.32
Trondheim|NO|63.43|10.40
Stavanger|NO|58.97|5.73
Tromsø|NO|69.65|18.96
Helsinki|FI|60.17|24.94
Tampere|FI|61.50|23.76
Turku|FI|60.45|22.27
Oulu|FI|65.01|25.47
Reykjavík;Reykjavik|IS|64.15|-21.94
Tallinn|EE|59.44|24.75
Tartu|EE|58.38|26.72
Riga|LV|56.95|24.11
Vilnius|LT|54.69|25.28
Kaunas|LT|54.90|23.90
Warschau;Warsaw;Warszawa|PL|52.23|21.01
Krakau;Kraków;Krakow|PL|50.06|19.94
Breslau;Wrocław;Wroclaw|PL|51.11|17.04
Posen;Poznań;Poznan|PL|52.41|16.93
Danzig;Gdańsk;Gdansk|PL|54.35|18.65
Łódź;Lodz|PL|51.76|19.46
Stettin;Szczecin|PL|53.43|14.55
Lublin|PL|51.25|22.57
Kattowitz;Katowice|PL|50.26|19.02
Bydgoszcz|PL|53.12|18.01
Prag;Prague;Praha|CZ|50.08|14.44
Brünn;Brno|CZ|49.20|16.61
Ostrava|CZ|49.82|18.26
Pilsen;Plzeň|CZ|49.74|13.38
Bratislava|SK|48.15|17.11
Košice;Kosice|SK|48.72|21.26
Budapest|HU|47.50|19.04
Debrecen|HU|47.53|21.63
Szeged|HU|46.25|20.15
Ljubljana|SI|46.06|14.51
Zagreb|HR|45.81|15.98
Split|HR|43.51|16.44
Rijeka|HR|45.33|14.44
Sarajevo|BA|43.86|18.41
Belgrad;Belgrade;Beograd|RS|44.79|20.45
Novi Sad|RS|45.27|19.83
Podgorica|ME|42.44|19.26
Skopje|MK|41.99|21.43
Tirana|AL|41.33|19.82
Pristina;Prishtina|XK|42.66|21.17
Bukarest;Bucharest;București|RO|44.43|26.10
Cluj-Napoca;Klausenburg|RO|46.77|23.59
Timișoara;Timisoara|RO|45.75|21.23
Iași;Iasi|RO|47.16|27.59
Constanța;Constanta|RO|44.18|28.65
Sofia|BG|42.70|23.32
Plowdiw;Plovdiv|BG|42.14|24.75
Warna;Varna|BG|43.21|27.91
Chișinău;Chisinau|MD|47.01|28.86
Kyjiw;Kyiv;Kiew|UA|50.45|30.52
Lwiw;Lviv|UA|49.84|24.03
Odessa;Odesa|UA|46.48|30.72
Charkiw;Kharkiv|UA|49.99|36.23
Dnipro|UA|48.46|35.05
Istanbul|TR|41.01|28.98
Ankara|TR|39.93|32.86
Izmir|TR|38.42|27.14
Antalya|TR|36.90|30.70
Bursa|TR|40.19|29.06
Tel Aviv|IL|32.09|34.78
Jerusalem|IL|31.77|35.21
Haifa|IL|32.79|34.99
Dubai|AE|25.20|55.27
Abu Dhabi|AE|24.45|54.38
Riad;Riyadh|SA|24.71|46.68
Dschidda;Jeddah|SA|21.49|39.19
Doha|QA|25.29|51.53
Kuwait-Stadt;Kuwait City|KW|29.38|47.99
Manama|BH|26.23|50.59
Maskat;Muscat|OM|23.59|58.41
Amman|JO|31.95|35.93
Beirut|LB|33.89|35.50
Kairo;Cairo|EG|30.04|31.24
Alexandria|EG|31.20|29.92
Casablanca|MA|33.57|-7.59
Marrakesch;Marrakech|MA|31.63|-7.99
Rabat|MA|34.02|-6.84
Tanger;Tangier|MA|35.76|-5.83
Tunis|TN|36.81|10.18
Algier;Algiers|DZ|36.75|3.06
Lagos|NG|6.52|3.38
Abuja|NG|9.08|7.40
Accra|GH|5.60|-0.19
Nairobi|KE|-1.29|36.82
Mombasa|KE|-4.04|39.67
Johannesburg|ZA|-26.20|28.05
Kapstadt;Cape Town|ZA|-33.92|18.42
Durban|ZA|-29.86|31.02
Pretoria|ZA|-25.75|28.19
Daressalam;Dar es Salaam|TZ|-6.79|39.21
Kampala|UG|0.35|32.58
Addis Abeba;Addis Ababa|ET|9.03|38.74
Dakar|SN|14.72|-17.47
Abidjan|CI|5.36|-4.01
Kigali|RW|-1.95|30.06
Mumbai|IN|19.08|72.88
Delhi;Neu-Delhi;New Delhi|IN|28.61|77.21
Bengaluru;Bangalore|IN|12.97|77.59
Hyderabad|IN|17.39|78.49
Chennai|IN|13.08|80.27
Kolkata|IN|22.57|88.36
Pune|IN|18.52|73.86
Ahmedabad|IN|23.02|72.57
Jaipur|IN|26.91|75.79
Kochi|IN|9.93|76.27
Karatschi;Karachi|PK|24.86|67.01
Lahore|PK|31.55|74.34
Islamabad|PK|33.68|73.05
Dhaka|BD|23.81|90.41
Colombo|LK|6.93|79.86
Kathmandu|NP|27.72|85.32
Jakarta|ID|-6.21|106.85
Surabaya|ID|-7.25|112.75
Bandung|ID|-6.92|107.61
Denpasar|ID|-8.65|115.22
Medan|ID|3.59|98.67
Yogyakarta|ID|-7.80|110.36
Manila|PH|14.60|120.98
Quezon City|PH|14.68|121.04
Cebu City;Cebu|PH|10.32|123.89
Davao City;Davao|PH|7.19|125.46
Kuala Lumpur|MY|3.14|101.69
George Town;Penang|MY|5.41|100.33
Johor Bahru|MY|1.49|103.74
Singapur;Singapore|SG|1.35|103.82
Bangkok|TH|13.76|100.50
Chiang Mai|TH|18.79|98.98
Phuket|TH|7.88|98.39
Ho-Chi-Minh-Stadt;Ho Chi Minh City|VN|10.82|106.63
Hanoi|VN|21.03|105.85
Da Nang|VN|16.05|108.20
Phnom Penh|KH|11.56|104.92
Tokio;Tokyo|JP|35.68|139.69
Osaka|JP|34.69|135.50
Yokohama|JP|35.44|139.64
Nagoya|JP|35.18|136.91
Sapporo|JP|43.06|141.35
Fukuoka|JP|33.59|130.40
Kyoto|JP|35.01|135.77
Kobe|JP|34.69|135.20
Sendai|JP|38.27|140.87
Hiroshima|JP|34.39|132.46
Naha|JP|26.21|127.68
Seoul|KR|37.57|126.98
Busan|KR|35.18|129.08
Incheon|KR|37.46|126.71
Daegu|KR|35.87|128.60
Daejeon|KR|36.35|127.38
Taipeh;Taipei|TW|25.03|121.57
Kaohsiung|TW|22.63|120.30
Taichung|TW|24.15|120.67
Hongkong;Hong Kong|HK|22.32|114.17
Macau|MO|22.20|113.54
Shanghai|CN|31.23|121.47
Peking;Beijing|CN|39.90|116.41
Guangzhou|CN|23.13|113.26
Shenzhen|CN|22.54|114.06
Chengdu|CN|30.57|104.07
Ulaanbaatar|MN|47.89|106.91
Almaty|KZ|43.24|76.89
Astana|KZ|51.17|71.45
Taschkent;Tashkent|UZ|41.30|69.24
Tiflis;Tbilisi|GE|41.72|44.79
Jerewan;Yerevan|AM|40.18|44.51
Baku|AZ|40.41|49.87
Sydney|AU|-33.87|151.21
Melbourne|AU|-37.81|144.96
Brisbane|AU|-27.47|153.03
Perth|AU|-31.95|115.86
Adelaide|AU|-34.93|138.60
Gold Coast|AU|-28.02|153.40
Canberra|AU|-35.28|149.13
Newcastle|AU|-32.93|151.78
Hobart|AU|-42.88|147.33
Darwin|AU|-12.46|130.84
Cairns|AU|-16.92|145.77
Auckland|NZ|-36.85|174.76
Wellington|NZ|-41.29|174.78
Christchurch|NZ|-43.53|172.64
Dunedin|NZ|-45.87|170.50
Suva|FJ|-18.14|178.44
New York;New York City;NYC|US|40.71|-74.01
Los Angeles|US|34.05|-118.24
Chicago|US|41.88|-87.63
Houston|US|29.76|-95.37
Phoenix|US|33.45|-112.07
Philadelphia|US|39.95|-75.17
San Antonio|US|29.42|-98.49
San Diego|US|32.72|-117.16
Dallas|US|32.78|-96.80
Austin|US|30.27|-97.74
San José;San Jose|US|37.34|-121.89
San Francisco|US|37.77|-122.42
Seattle|US|47.61|-122.33
Portland|US|45.52|-122.68
Denver|US|39.74|-104.99
Las Vegas|US|36.17|-115.14
Salt Lake City|US|40.76|-111.89
Minneapolis|US|44.98|-93.27
Kansas City|US|39.10|-94.58
St. Louis|US|38.63|-90.20
Nashville|US|36.16|-86.78
Atlanta|US|33.75|-84.39
Miami|US|25.76|-80.19
Orlando|US|28.54|-81.38
Tampa|US|27.95|-82.46
Charlotte|US|35.23|-80.84
Washington;Washington, D.C.|US|38.91|-77.04
Baltimore|US|39.29|-76.61
Boston|US|42.36|-71.06
Pittsburgh|US|40.44|-79.99
Detroit|US|42.33|-83.05
Cleveland|US|41.50|-81.69
Columbus|US|39.96|-83.00
Indianapolis|US|39.77|-86.16
Milwaukee|US|43.04|-87.91
New Orleans|US|29.95|-90.07
Sacramento|US|38.58|-121.49
Albuquerque|US|35.08|-106.65
Honolulu|US|21.31|-157.86
Anchorage|US|61.22|-149.90
Raleigh|US|35.78|-78.64
Richmond|US|37.54|-77.44
Buffalo|US|42.89|-78.88
El Paso|US|31.76|-106.49
Oklahoma City|US|35.47|-97.52
Memphis|US|35.15|-90.05
Louisville|US|38.25|-85.76
Cincinnati|US|39.10|-84.51
Jacksonville|US|30.33|-81.66
Tucson|US|32.22|-110.97
Boise|US|43.62|-116.20
Omaha|US|41.26|-95.93
Madison|US|43.07|-89.40
Providence|US|41.82|-71.41
San Juan|PR|18.47|-66.11
Toronto|CA|43.65|-79.38
Montreal;Montréal|CA|45.50|-73.57
Vancouver|CA|49.28|-123.12
Calgary|CA|51.05|-114.07
Edmonton|CA|53.55|-113.49
Ottawa|CA|45.42|-75.70
Winnipeg|CA|49.90|-97.14
Québec;Quebec City|CA|46.81|-71.21
Halifax|CA|44.65|-63.58
Victoria|CA|48.43|-123.37
Mexiko-Stadt;Mexico City;Ciudad de México;CDMX|MX|19.43|-99.13
Guadalajara|MX|20.66|-103.35
Monterrey|MX|25.69|-100.32
Puebla|MX|19.04|-98.21
Tijuana|MX|32.51|-117.04
León;Leon|MX|21.12|-101.68
Mérida;Merida|MX|20.97|-89.62
Cancún;Cancun|MX|21.16|-86.85
Querétaro;Queretaro|MX|20.59|-100.39
Ciudad Juárez;Ciudad Juarez|MX|31.69|-106.42
Hermosillo|MX|29.07|-110.96
Chihuahua|MX|28.63|-106.07
Toluca|MX|19.28|-99.66
Oaxaca|MX|17.07|-96.73
Veracruz|MX|19.17|-96.13
Culiacán;Culiacan|MX|24.81|-107.39
Aguascalientes|MX|21.88|-102.29
San Luis Potosí|MX|22.15|-100.98
Morelia|MX|19.70|-101.19
Guatemala-Stadt;Guatemala City|GT|14.63|-90.51
San Salvador|SV|13.69|-89.19
Tegucigalpa|HN|14.07|-87.19
San Pedro Sula|HN|15.50|-88.03
Managua|NI|12.11|-86.24
San José|CR|9.93|-84.08
Panama-Stadt;Panama City|PA|8.98|-79.52
Santo Domingo|DO|18.49|-69.93
Santiago de los Caballeros|DO|19.45|-70.70
Kingston|JM|17.97|-76.79
Havanna;Havana;La Habana|CU|23.11|-82.37
Port of Spain|TT|10.66|-61.51
São Paulo;Sao Paulo|BR|-23.55|-46.63
Rio de Janeiro|BR|-22.91|-43.17
Brasília;Brasilia|BR|-15.79|-47.88
Salvador|BR|-12.97|-38.50
Fortaleza|BR|-3.73|-38.53
Belo Horizonte|BR|-19.92|-43.94
Manaus|BR|-3.12|-60.02
Curitiba|BR|-25.43|-49.27
Recife|BR|-8.05|-34.88
Porto Alegre|BR|-30.03|-51.23
Belém;Belem|BR|-1.46|-48.49
Goiânia;Goiania|BR|-16.69|-49.26
Florianópolis;Florianopolis|BR|-27.60|-48.55
Campinas|BR|-22.91|-47.06
Natal|BR|-5.79|-35.21
Vitória;Vitoria|BR|-20.32|-40.34
São Luís;Sao Luis|BR|-2.53|-44.30
Maceió;Maceio|BR|-9.67|-35.74
João Pessoa;Joao Pessoa|BR|-7.12|-34.86
Campo Grande|BR|-20.47|-54.62
Cuiabá;Cuiaba|BR|-15.60|-56.10
Teresina|BR|-5.09|-42.80
Buenos Aires|AR|-34.60|-58.38
Córdoba;Cordoba|AR|-31.42|-64.18
Rosario|AR|-32.95|-60.65
Mendoza|AR|-32.89|-68.83
La Plata|AR|-34.92|-57.95
Mar del Plata|AR|-38.00|-57.56
San Miguel de Tucumán;Tucumán|AR|-26.81|-65.22
Salta|AR|-24.78|-65.41
Neuquén;Neuquen|AR|-38.95|-68.06
Santiago;Santiago de Chile|CL|-33.45|-70.67
Valparaíso;Valparaiso|CL|-33.05|-71.62
Concepción;Concepcion|CL|-36.83|-73.05
Antofagasta|CL|-23.65|-70.40
La Serena|CL|-29.90|-71.25
Temuco|CL|-38.74|-72.60
Bogotá;Bogota|CO|4.71|-74.07
Medellín;Medellin|CO|6.24|-75.58
Cali|CO|3.45|-76.53
Barranquilla|CO|10.97|-74.80
Cartagena|CO|10.39|-75.48
Bucaramanga|CO|7.12|-73.12
Pereira|CO|4.81|-75.69
Lima|PE|-12.05|-77.04
Arequipa|PE|-16.41|-71.54
Trujillo|PE|-8.11|-79.03
Cusco|PE|-13.53|-71.97
Quito|EC|-0.18|-78.47
Guayaquil|EC|-2.17|-79.92
Cuenca|EC|-2.90|-79.00
Caracas|VE|10.48|-66.90
Maracaibo|VE|10.65|-71.64
Valencia|VE|10.16|-68.00
La Paz|BO|-16.50|-68.15
Santa Cruz de la Sierra|BO|-17.78|-63.18
Cochabamba|BO|-17.41|-66.16
Asunción;Asuncion|PY|-25.26|-57.58
Montevideo|UY|-34.90|-56.16`;

// Namen vergleichbar machen: ohne Akzente, klein, nur Buchstaben und Ziffern. Benutzt von app.js, scan.js und dem Bau.
const fold = (s) => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// Die übrigen Städte der Welt liegen nach dem ersten Buchstaben ihres gefalteten Namens geteilt in /cities/<schlüssel>.txt.
const cityShard = (text) => { const c = fold(text)[0]; return !c ? '' : c >= 'a' && c <= 'z' ? c : '0'; };

const PLACES = RAW.split('\n').map((line) => {
  const [names, cc, lat, lon] = line.split('|');
  return { names: names.split(';'), cc, lat: +lat, lon: +lon };
});

const COUNTRIES ='AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ');
