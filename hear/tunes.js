// Tunes from there: one YouTube song per city, the stand-in until visitor audio notes are ready.
// id = the YouTube video id (the part after watch?v=). To swap a song, change artist, song, id and line together.
const HEAR_TUNES = [
  {"id": "2zNSgSzhBfM", "city": "Seattle", "st": "WA", "artist": "Macklemore & Ryan Lewis", "song": "Can't Hold Us", "line": "a Seattle duo, through and through.", "tags": [], "x": 97.7, "y": 46.2, "listed": true},
  {"id": "gGdGFtwCNBE", "city": "Las Vegas", "st": "NV", "artist": "The Killers", "song": "Mr. Brightside", "line": "the band formed right here in Las Vegas.", "tags": [], "x": 153.0, "y": 328.1, "listed": true},
  {"id": "zvCBSSwgtg4", "city": "Denver", "st": "CO", "artist": "The Lumineers", "song": "Ho Hey", "line": "they moved to Denver to chase the music. sound familiar?", "tags": [], "x": 342.9, "y": 273.9, "listed": true},
  {"id": "0G383538qzQ", "city": "Austin", "st": "TX", "artist": "Black Pumas", "song": "Colors", "line": "formed in Austin, where live music is a way of life.", "tags": [], "x": 464.0, "y": 497.4, "listed": true},
  {"id": "H9tEvfIsDyo", "city": "Minneapolis", "st": "MN", "artist": "Prince", "song": "Kiss", "line": "born in Minneapolis, and he never really left.", "tags": [], "x": 541.9, "y": 161.0, "listed": true},
  {"id": "RtSDWq6HsJE", "city": "St. Louis", "st": "MO", "artist": "Nelly", "song": "Ride Wit Me", "line": "raised in St. Louis, and he made sure you knew it.", "tags": [], "x": 599.8, "y": 303.6, "listed": true},
  {"id": "UePtoxDhJSw", "city": "Pittsburgh", "st": "PA", "artist": "Wiz Khalifa", "song": "Black and Yellow", "line": "a whole song about Pittsburgh's team colors.", "tags": [], "x": 770.7, "y": 242.2, "listed": true},
  {"id": "PWgvGjAhvIw", "city": "Atlanta", "st": "GA", "artist": "Outkast", "song": "Hey Ya!", "line": "the Atlanta duo that put the city's sound on the map.", "tags": [], "x": 715.0, "y": 405.1, "listed": true},
  {"id": "khMkNSf2Jwg", "city": "Tampa", "st": "FL", "artist": "Doechii", "song": "What It Is", "line": "Tampa born and raised.", "tags": [], "x": 769.5, "y": 530.9, "listed": true},
  {"id": "54ItEmCnP80", "city": "Miami", "st": "FL", "artist": "Gloria Estefan & Miami Sound Machine", "song": "Conga", "line": "the city is right there in the band's name.", "tags": [], "x": 822.7, "y": 572.5, "listed": true},
  {"id": "kVpv8-5XWOI", "city": "San Francisco", "st": "CA", "artist": "Train", "song": "Hey, Soul Sister", "line": "the band got together in San Francisco.", "tags": [], "x": 34.8, "y": 261.4, "listed": true},
  {"id": "lYipMv5CgMo", "city": "Washington", "st": "DC", "artist": "Chuck Brown & the Soul Searchers", "song": "Bustin' Loose", "line": "the godfather of go-go, DC's own homegrown sound.", "tags": [], "x": 827.4, "y": 267.3, "listed": true},
  {"id": "t4QK8RxCAwo", "city": "Boston", "st": "MA", "artist": "Boston", "song": "More Than a Feeling", "line": "they liked the city so much, they took the name.", "tags": [], "x": 908.7, "y": 167.1, "listed": true},
  {"id": "pBkHHoOIIn8", "city": "Portland", "st": "OR", "artist": "Portugal. The Man", "song": "Feel It Still", "line": "they moved from Alaska and made Portland home.", "tags": [], "x": 79.4, "y": 90.3, "listed": true},
  {"id": "Eo-KmOd3i7s", "city": "Orlando", "st": "FL", "artist": "*NSYNC", "song": "Bye Bye Bye", "line": "the group got its start in Orlando.", "tags": [], "x": 789.0, "y": 514.6, "listed": true},
  {"id": "_W44NZvHc9I", "city": "New York", "st": "NY", "artist": "Alicia Keys", "song": "Empire State of Mind (Part II)", "line": "a New Yorker's love letter to New York.", "tags": [], "x": 869.8, "y": 215.8, "listed": true},
  {"id": "1TffpkE2GU4", "city": "Los Angeles", "st": "CA", "artist": "HAIM", "song": "The Wire", "line": "three sisters from the San Fernando Valley.", "tags": [], "x": 86.8, "y": 363.1, "listed": true},
  {"id": "6JCLY0Rlx6Q", "city": "Cincinnati", "st": "OH", "artist": "WALK THE MOON", "song": "Shut Up and Dance", "line": "an Ohio band that calls Cincinnati home.", "tags": [], "x": 697.9, "y": 283.7, "listed": true},
  {"id": "-CPCs7vVz6s", "city": "Dallas", "st": "TX", "artist": "Erykah Badu", "song": "On & On", "line": "born in Dallas, and still loyal to it.", "tags": [], "x": 482.9, "y": 440.5, "listed": true},
  {"id": "IGj24KHhMFw", "city": "Raleigh", "st": "NC", "artist": "The Connells", "song": "'74-'75", "line": "a Raleigh band with a hit that traveled the world.", "tags": [], "x": 812.9, "y": 343.1, "listed": true},
  {"id": "VXV8oyIsvpE", "city": "Boulder", "st": "CO", "artist": "Big Head Todd and the Monsters", "song": "Bittersweet", "line": "they cut their teeth playing around Boulder.", "tags": [], "x": 338.6, "y": 267.1, "listed": true}
];
