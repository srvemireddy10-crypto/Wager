-- =====================================================================
-- WAGER — content variety: banks, per-player history, two new games
-- Run after 0001–0003. Safe to re-run.
--
-- Content comes from two sources:
--   * banks (tables below): typing sentences, trivia, countries, elements,
--     word lists — selected least-recently-seen first
--   * procedural generators (0005): math, patterns, logic, memory layouts,
--     reaction scenarios, generated sentences
-- wager_private.content_seen remembers what each player has been shown so
-- the generators can avoid repeating it.
-- =====================================================================

-- New category + games ------------------------------------------------------

alter table public.games drop constraint if exists games_category_check;
alter table public.games add constraint games_category_check
  check (category in ('Reflex','Memory','Mathematics','Strategy','Knowledge','Precision','Logic'));

insert into public.games (id, name, category, description, difficulty, is_active, time_limit_s, sort_order) values
  ('reaction', 'Reaction Test',       'Reflex',      'Colors, shapes and decoys change every round. Hit only the right signal.', 1, true, 75, 1),
  ('memory',   'Memory Master',       'Memory',      'Digits, letters, colors, symbols or a spatial grid — memorize the sequence and repeat it.', 2, true, 300, 2),
  ('math',     'Mental Math',         'Mathematics', 'Arithmetic, percentages, fractions, powers and missing numbers that ramp up as you go.', 2, true, 62, 3),
  ('typing',   'Typing Race',         'Precision',   'Fresh sentences, passages or word mixes every race. Speed and accuracy both count.', 2, true, 125, 4),
  ('pattern',  'Pattern Recognition', 'Strategy',    'Number, letter, shape, color, size and odd-one-out puzzles across ten rounds.', 3, true, 240, 5),
  ('logic',    'Logic Puzzles',       'Logic',       'Orderings, syllogisms, codes, clocks, directions and word problems — reason fast.', 3, true, 400, 6),
  ('trivia',   'Knowledge Quiz',      'Knowledge',   'Twelve questions across science, history, geography, arts, sport and more.', 2, true, 230, 7),
  ('chess',    'Chess',               'Strategy',    'Classic blitz chess with ranked matchmaking.', 3, false, 600, 8),
  ('geography','Geography Challenge', 'Knowledge',   'Flags, capitals and borders.', 2, false, 180, 9),
  ('precision','Precision Challenge', 'Precision',   'Hit shrinking targets with pixel-perfect accuracy.', 3, false, 60, 10),
  ('colorrush','Color Rush',          'Reflex',      'Does the word match its color? Decide in a split second.', 2, false, 45, 11),
  ('wordhunt', 'Word Hunt',           'Knowledge',   'Find as many words as you can in a grid of letters.', 2, false, 90, 12),
  ('sudoku',   'Sudoku Sprint',       'Mathematics', 'Head-to-head mini sudoku.', 3, false, 300, 13),
  ('cardflip', 'Card Flip',           'Memory',      'Flip, remember, match.', 1, false, 60, 14)
on conflict (id) do update set name = excluded.name, category = excluded.category, description = excluded.description,
  difficulty = excluded.difficulty, is_active = excluded.is_active, time_limit_s = excluded.time_limit_s, sort_order = excluded.sort_order;

-- Per-player content history -------------------------------------------------

create table if not exists wager_private.content_seen (
  user_id  uuid not null references public.users (id) on delete cascade,
  game_id  text not null,
  item_key text not null,
  seen_at  timestamptz not null default now(),
  primary key (user_id, game_id, item_key)
);
create index if not exists content_seen_recent_idx on wager_private.content_seen (user_id, game_id, seen_at desc);

-- Banks ---------------------------------------------------------------------

create table if not exists wager_private.typing_sentences (
  id   int generated always as identity primary key,
  tier smallint not null check (tier between 1 and 3),
  body text not null unique
);

create table if not exists wager_private.word_bank (
  kind text not null,
  word text not null,
  grp  text,
  fam  text,
  primary key (kind, word)
);

create table if not exists wager_private.trivia (
  id   text primary key,
  cat  text not null,
  tier smallint not null check (tier between 1 and 3),
  q    text not null,
  a    text not null,
  w    text[] not null check (array_length(w, 1) = 3)
);

create table if not exists wager_private.geo (
  country text primary key,
  capital text not null,
  region  text not null,
  tier    smallint not null check (tier between 1 and 3),
  cont_q  boolean not null default true   -- false for transcontinental countries
);

create table if not exists wager_private.elements (
  num    int primary key,
  symbol text not null unique,
  name   text not null unique,
  tier   smallint not null check (tier between 1 and 3)
);

revoke all on wager_private.content_seen, wager_private.typing_sentences, wager_private.word_bank,
  wager_private.trivia, wager_private.geo, wager_private.elements from public, anon, authenticated;

-- Typing sentences (original) ------------------------------------------------

insert into wager_private.typing_sentences (tier, body) values
  (1, 'The sun rose slowly over the quiet hills.'),
  (1, 'A small boat drifted across the calm lake.'),
  (1, 'We packed our bags and left before dawn.'),
  (1, 'The old dog slept beside the warm fire.'),
  (1, 'Fresh bread filled the kitchen with a sweet smell.'),
  (1, 'She read three chapters before falling asleep.'),
  (1, 'The wind pushed the clouds across the sky.'),
  (1, 'Every player wants to win the final round.'),
  (1, 'Bright lights danced on the surface of the river.'),
  (1, 'He found a silver key under the front step.'),
  (1, 'The children built a fort out of pillows.'),
  (1, 'Rain tapped softly against the bedroom window.'),
  (1, 'A tall tree stood alone in the open field.'),
  (1, 'The train arrived at the station right on time.'),
  (1, 'Our team practiced hard for the big match.'),
  (1, 'The cat watched the birds from the garden wall.'),
  (1, 'Snow covered the mountain road overnight.'),
  (1, 'They planted tomatoes and beans in the spring.'),
  (1, 'The museum opens its doors at nine every morning.'),
  (1, 'A gentle breeze carried the smell of the sea.'),
  (1, 'Practice makes every move feel more natural.'),
  (1, 'The baker sold out of rolls before noon.'),
  (1, 'Two friends shared a pizza on the porch.'),
  (1, 'The lighthouse blinked through the thick fog.'),
  (1, 'She tied her shoes and ran down the hill.'),
  (1, 'The market was busy with people and noise.'),
  (1, 'A red kite climbed high above the beach.'),
  (1, 'He fixed the bike with a small wrench.'),
  (1, 'The library was silent except for turning pages.'),
  (1, 'We watched the stars until the fire burned low.'),
  (1, 'The puppy chased its tail in circles.'),
  (1, 'Clear water rushed over the smooth stones.'),
  (1, 'Our neighbor grows roses along the fence.'),
  (1, 'The game ended with a perfect final shot.'),
  (1, 'Warm soup is best on a cold evening.'),
  (1, 'The farmer opened the gate for the sheep.'),
  (1, 'A blue bird landed on the open window.'),
  (1, 'The streets were empty after the storm.'),
  (1, 'She painted the door a bright shade of yellow.'),
  (1, 'Quick hands and calm minds win close games.'),
  (2, 'After a long week of work, the whole family drove to the coast for a quiet weekend.'),
  (2, 'The new player studied every opponent carefully, looking for small habits and patterns.'),
  (2, 'When the power went out, we lit candles and played cards until midnight.'),
  (2, 'A good coach knows when to push the team and when to let them rest.'),
  (2, 'The bridge swayed slightly in the wind, but the engineers said it was perfectly safe.'),
  (2, 'Before the race began, the runners stretched, drank water, and found their places.'),
  (2, 'The garden looked ordinary by day, but at night it glowed with hundreds of fireflies.'),
  (2, 'Most mistakes happen when we rush, so slow down and focus on each step.'),
  (2, 'The old map showed a hidden path that wound through the forest to a forgotten lake.'),
  (2, 'She practiced the piano every evening, even on days when she felt too tired to play.'),
  (2, 'Our flight was delayed for hours, so we explored the airport and tried new snacks.'),
  (2, 'The chef tasted the sauce, added a pinch of salt, and smiled with satisfaction.'),
  (2, 'Winning feels great, but learning from a loss can make you a stronger player.'),
  (2, 'The streets filled with music, color, and laughter as the festival finally began.'),
  (2, 'He kept a small notebook in his pocket to write down ideas whenever they appeared.'),
  (2, 'The storm passed quickly, leaving the air fresh and the sidewalks shining with rain.'),
  (2, 'Every great team has players who support each other when the pressure is highest.'),
  (2, 'The kitten climbed onto the bookshelf, knocked over a vase, and looked very proud.'),
  (2, 'Scientists study the ocean floor to understand how life survives in total darkness.'),
  (2, 'We followed the river downstream until we reached a small village with a stone bridge.'),
  (2, 'Reading the rules carefully before a match can save you from silly mistakes.'),
  (2, 'The volunteers cleaned the park, planted new trees, and painted the old benches.'),
  (2, 'She solved the puzzle in minutes, while the rest of us were still reading the clues.'),
  (2, 'The museum displayed tools, jewelry, and pottery from a civilization long gone.'),
  (2, 'Smooth, steady typing is usually faster than frantic bursts followed by corrections.'),
  (2, 'Our neighbor builds model ships, each one taking months of patient, careful work.'),
  (2, 'The mountain cabin had no internet, which turned out to be the best part of the trip.'),
  (2, 'As the sun set, the sky turned orange, then pink, and finally a deep shade of purple.'),
  (2, 'The robot rolled across the floor, scanned the room, and beeped twice in approval.'),
  (2, 'He trained every morning before school, slowly improving his time on the long course.'),
  (2, 'A clear plan, a calm mind, and quick reactions are the keys to winning close games.'),
  (2, 'The bakery on the corner opens early, and the line usually stretches down the block.'),
  (2, 'They hiked for hours through thick fog, guided only by a compass and a paper map.'),
  (2, 'Small daily habits, repeated over months, can lead to surprisingly large results.'),
  (2, 'The orchestra tuned their instruments while the audience slowly found their seats.'),
  (2, 'When the final whistle blew, the crowd rose to its feet and cheered for both teams.'),
  (2, 'The detective noticed a muddy footprint near the window that everyone else had missed.'),
  (2, 'Learning a new language takes patience, but every new word opens another door.'),
  (2, 'The ferry crossed the bay slowly, rocking gently as seagulls followed close behind.'),
  (2, 'Our science project tested which materials kept ice frozen for the longest time.'),
  (3, 'On March 14, 2015, at 9:26 a.m., math fans celebrated because the date matched the first digits of pi.'),
  (3, 'The recipe calls for 2 cups of flour, 3 eggs, 1/2 cup of sugar, and exactly 175 grams of butter.'),
  (3, '"Are you ready?" the referee asked; both players nodded, and the clock started counting down from 60.'),
  (3, 'Order #4821 shipped on Tuesday (two days late), but the tracking page still says "processing."'),
  (3, 'Our team scored 87 points in the first half, then added 43 more; the final score was 130-118.'),
  (3, 'Room 214 is on the second floor, next to the elevator; the meeting starts at 3:45 p.m. sharp.'),
  (3, 'The marathon is 42.195 km long, and the winner finished in 2 hours, 4 minutes, and 31 seconds.'),
  (3, 'Her password rules were strict: 12 characters, one number, one symbol (like @ or #), and no spaces.'),
  (3, '"Slow is smooth," the coach said, "and smooth becomes fast if you practice every single day."'),
  (3, 'Mount Kilimanjaro rises 5,895 meters above sea level; most climbers need 6 to 8 days to reach the top.'),
  (3, 'The invoice listed 3 monitors at $189.99 each, 2 keyboards at $49.50, and free shipping over $250.'),
  (3, 'Flight UA-907 departs from Gate 22B at 07:15 and lands in Denver at 09:40 local time.'),
  (3, 'In the 1990s, a fast home connection ran at 56 kbps; today, 1 Gbps is common in many cities.'),
  (3, 'The quiz had 25 questions: 10 on history, 8 on science, and 7 on geography (plus 3 bonus ones).'),
  (3, '"Wait - did you save the file?" she asked, staring at the screen as the battery dropped to 2%.'),
  (3, 'Train 3 leaves at 6:05, train 7 at 6:20, and the express (train 12) skips stations 4 through 9.'),
  (3, 'The survey of 1,250 players found that 68% preferred short matches, while 23% liked longer ones.'),
  (3, 'Step 1: open the box. Step 2: remove the tray. Step 3: connect cable A to port B (not port C).'),
  (3, 'Our hike covered 18.6 miles, climbed 3,400 feet, and took just over 9 hours, including breaks.'),
  (3, 'The library''s rare collection holds 312 maps, 47 globes, and one atlas dated 1652.'),
  (3, '"Turn left at the 3rd light," the driver said, "then go 400 meters and look for the blue sign."'),
  (3, 'Prices rose 4.5% in May; analysts expected 3.8%, so the markets reacted quickly (and nervously).'),
  (3, 'Lab results: sample A measured 7.21, sample B measured 6.98, and sample C failed the test twice.'),
  (3, 'The stadium seats 52,000 fans, but on opening night, 61,400 people tried to buy tickets online.'),
  (3, 'Q: What has 88 keys but can''t open a single door? A: A piano, of course!'),
  (3, 'Use the code SPRING-24 before 11:59 p.m. on April 30 to save 15% on orders above $60.'),
  (3, 'Version 3.2.1 fixed 14 bugs, improved load times by 40%, and added a dark mode (finally).'),
  (3, 'She ran the 400 m in 52.8 seconds; her personal best, set in 2019, was 0.6 seconds faster.'),
  (3, 'The ship''s log read: "Day 37 - calm seas, light wind from the NE, 212 nautical miles covered."'),
  (3, 'Of the 9 planets once listed, only 8 remain official; Pluto was reclassified in August 2006.')
on conflict (body) do nothing;

-- Word lists ----------------------------------------------------------------

insert into wager_private.word_bank (kind, word)
select k, w from (
  select 'adj' k, unnest(string_to_array('quiet,brave,tiny,ancient,golden,curious,clever,sleepy,bright,rusty,gentle,silver,hungry,careful,wooden,shiny,patient,nervous,cheerful,distant,heavy,fragile,colorful,mighty,humble,restless,eager,polished,frozen,sturdy,crooked,elegant,dusty,playful,loyal,swift,stubborn,cozy,odd,ordinary,purple,enormous,lucky,noisy,tidy', ',')) w
  union all select 'agent', unnest(string_to_array('baker,sailor,captain,farmer,pilot,painter,teacher,student,wizard,knight,robot,puppy,kitten,fox,owl,rabbit,parrot,detective,musician,inventor,gardener,explorer,giant,dragon,monkey,astronaut,librarian,chef,poet,goalkeeper,mechanic,raccoon,turtle,squirrel', ','))
  union all select 'thing', unnest(string_to_array('lantern,bicycle,violin,compass,kettle,tractor,notebook,castle,rocket,umbrella,basket,ladder,puzzle,window,engine,ribbon,pebble,statue,blanket,camera,map,mirror,pencil,wagon,helmet,sail,trumpet,clock,suitcase,bucket,telescope,envelope,scarf,trophy,candle,guitar,backpack,sandwich,kite,globe,feather,canoe,shovel,teapot,drum', ','))
  union all select 'verb', unnest(string_to_array('painted,carried,found,lifted,moved,opened,fixed,cleaned,chased,followed,watched,pushed,pulled,built,packed,wrapped,dropped,caught,borrowed,repaired,polished,measured,sketched,discovered,collected,guarded,delivered,traded,folded,launched,rescued,tossed,spotted,sorted,balanced,shared,stacked,hid,admired,decorated', ','))
  union all select 'place', unnest(string_to_array('near the harbor|under the bridge|behind the old barn|across the busy market|beside the river|inside the museum|on the windy hill|at the edge of town|in the quiet library|by the train station|through the narrow alley|past the lighthouse|around the frozen lake|over the garden wall|along the sandy beach|beneath the tall pines|outside the bakery|on the crowded platform|next to the fountain|in the dusty attic', '|'))
  union all select 'time', unnest(string_to_array('Early one morning|Late at night|Just before sunset|On a rainy Tuesday|During the long winter|After the storm|At exactly noon|Before breakfast|Every summer|Last weekend|On the first day of spring|Long after midnight|Halfway through the festival|Without any warning', '|'))
  union all select 'adv', unnest(string_to_array('slowly,carefully,quickly,quietly,proudly,gently,eagerly,nervously,happily,boldly,calmly,swiftly,patiently,cheerfully,secretly,neatly', ','))
  union all select 'name', unnest(string_to_array('Maya,Leo,Aria,Noah,Zara,Felix,Ivy,Omar,Lena,Kai,Nora,Theo,Iris,Ravi,Elsa,Jonah,Mila,Hugo,Ada,Sami,Tara,Ezra,Lucia,Dev', ','))
  union all select 'common', unnest(string_to_array('about,after,again,air,also,always,answer,around,back,ball,band,bell,best,bird,black,blue,boat,body,book,bright,bring,build,call,card,care,carry,catch,city,clean,clear,close,cloud,cold,color,come,cook,corn,count,cover,cross,dance,dark,day,deep,door,down,draw,dream,drive,drop,early,earth,east,easy,edge,end,even,every,eye,face,fair,fall,farm,fast,field,fill,find,fine,fire,first,fish,five,flat,floor,flow,fly,food,foot,form,four,free,fresh,friend,front,full,game,garden,give,glass,gold,good,grass,great,green,ground,group,grow,half,hand,happy,hard,head,hear,heart,heat,help,high,hill,hold,home,hope,horse,hour,house,idea,iron,island,jump,just,keep,kind,king,land,large,last,late,laugh,lead,learn,leave,left,light,line,list,little,live,long,look,loud,love,low,make,many,map,mark,match,meet,mind,miss,moon,more,most,move,music,name,near,need,never,new,next,night,north,note,number,ocean,often,open,order,other,page,paint,paper,park,part,party,pass,path,peace,people,piece,place,plan,plant,play,point,power,press,pull,quick,quiet,race,rain,reach,read,ready,real,rest,rich,ride,right,ring,river,road,rock,room,round,rule,run,safe,sail,salt,sand,save,school,score,sea,seat,seed,send,shape,share,sharp,ship,shore,short,show,side,sign,silver,simple,sing,sleep,slow,small,smile,snow,soft,song,sound,south,space,speak,speed,spring,stand,star,start,step,stone,stop,storm,story,strong,sugar,summer,sun,sure,swim,table,tail,take,talk,team,tell,ten,test,thing,think,three,time,today,tool,top,touch,town,track,train,tree,true,turn,under,until,voice,wait,walk,wall,warm,watch,water,wave,week,west,wheel,white,whole,wide,wild,wind,window,winter,wish,wood,word,work,world,write,year,young', ','))
  union all select 'long', unnest(string_to_array('absolute,accurate,adventure,afternoon,agreement,ancient,anywhere,attention,available,beautiful,beginning,boundary,brilliant,calculate,calendar,celebrate,challenge,champion,character,chocolate,community,complete,condition,confident,consider,continue,conversation,curious,dangerous,decision,delicate,delivery,determine,different,difficult,direction,discover,distance,education,electric,elephant,elevator,encourage,energetic,especially,excellent,exercise,experience,explanation,familiar,favorite,festival,fortunate,frequency,generous,geography,gradually,grateful,happiness,harmony,helicopter,hesitate,holiday,horizon,imagine,important,incredible,independent,instrument,interesting,invisible,journey,keyboard,knowledge,landscape,language,lightning,literature,magnificent,marathon,mechanical,memorable,microphone,midnight,mountain,mysterious,necessary,neighbor,newspaper,notebook,obstacle,ordinary,orchestra,organize,original,paragraph,particular,passenger,patience,performance,photograph,pleasure,population,possible,practice,precision,probably,quality,question,reaction,recognize,remarkable,remember,restaurant,rhythm,satellite,schedule,scientist,separate,silence,situation,something,sometimes,spectacular,strategy,strength,structure,submarine,successful,surprise,symphony,telescope,temperature,thousand,tomorrow,tournament,treasure,triangle,umbrella,understand,universe,unusual,vacation,valuable,vegetable,velocity,victory,volcano,wonderful,yesterday', ','))
  union all select 'code', unnest(string_to_array('CAT,DOG,SUN,MAP,BIRD,FISH,LAMP,ROCK,TREE,MOON,STAR,BOOK,GAME,CODE,WIND,SHIP,GOLD,RAIN,SNOW,KING,LION,BEAR,WOLF,DUCK,FROG,PLAN,MIND,CAKE,DOOR,HAND,BELL,SALT,MILK,RING,LEAF,SEED,FIRE,WAVE,CLAY,NEST,PATH,JUMP,KITE,ROSE,TIDE', ','))
  union all select 'nonsense', unnest(string_to_array('bloop,zorp,flurb,glim,snark,worb,plink,trel,vask,quib,drell,mup,frond,blick,taz', ','))
  union all select 'object', unnest(string_to_array('apple,melon,brick,marble,coin,stone,book,pear,lemon,cube,shell,candle', ','))
  union all select 'item', unnest(string_to_array('pens,apples,tickets,notebooks,candles,stamps,stickers,cookies,bottles,batteries', ','))
) s(k, w)
on conflict do nothing;

-- Odd-one-out groups (kind = 'group'; grp = group, fam = family). Groups are disjoint.
insert into wager_private.word_bank (kind, word, grp, fam)
select 'group', w, g, f from (
  select 'fruits' g, 'food' f, unnest(string_to_array('apple,banana,cherry,grape,mango,peach,pear,plum,lemon,kiwi,apricot,melon', ',')) w
  union all select 'vegetables', 'food', unnest(string_to_array('carrot,potato,onion,cabbage,spinach,lettuce,broccoli,celery,turnip,radish', ','))
  union all select 'birds', 'animals', unnest(string_to_array('eagle,sparrow,owl,parrot,penguin,robin,falcon,swan,crow,pelican', ','))
  union all select 'fish', 'animals', unnest(string_to_array('salmon,trout,tuna,cod,carp,herring,mackerel,sardine,shark,halibut', ','))
  union all select 'mammals', 'animals', unnest(string_to_array('horse,tiger,rabbit,elephant,wolf,giraffe,camel,bear,zebra,squirrel', ','))
  union all select 'insects', 'animals', unnest(string_to_array('ant,beetle,wasp,moth,butterfly,ladybug,grasshopper,dragonfly,bee,mosquito', ','))
  union all select 'instruments', 'objects', unnest(string_to_array('piano,violin,flute,trumpet,guitar,drum,cello,harp,clarinet,trombone', ','))
  union all select 'furniture', 'objects', unnest(string_to_array('chair,table,sofa,wardrobe,desk,bench,stool,bookshelf,dresser,cabinet', ','))
  union all select 'tools', 'objects', unnest(string_to_array('hammer,wrench,saw,drill,screwdriver,pliers,chisel,rake,axe,shovel', ','))
  union all select 'colors', 'ideas', unnest(string_to_array('red,blue,green,yellow,purple,scarlet,turquoise,magenta,beige,indigo', ','))
  union all select 'shapes', 'ideas', unnest(string_to_array('circle,triangle,square,hexagon,pentagon,oval,rectangle,octagon', ','))
  union all select 'sports', 'ideas', unnest(string_to_array('tennis,soccer,hockey,rugby,golf,baseball,volleyball,boxing,badminton,cricket', ','))
  union all select 'weather', 'nature', unnest(string_to_array('rain,snow,hail,fog,thunder,sleet,drizzle,frost', ','))
  union all select 'planets', 'nature', unnest(string_to_array('Mars,Venus,Jupiter,Saturn,Neptune,Uranus,Mercury,Earth', ','))
  union all select 'metals', 'nature', unnest(string_to_array('iron,copper,silver,gold,zinc,tin,nickel,platinum,lead,aluminium', ','))
  union all select 'trees', 'nature', unnest(string_to_array('oak,maple,pine,birch,willow,cedar,elm,spruce', ','))
) s
on conflict do nothing;

-- Countries and capitals ------------------------------------------------------
-- Countries whose capital is disputed, split or currently moving are left out.

insert into wager_private.geo (country, capital, region, tier, cont_q) values
  ('France','Paris','Europe',1,true), ('Germany','Berlin','Europe',1,true), ('Italy','Rome','Europe',1,true),
  ('Spain','Madrid','Europe',1,true), ('the United Kingdom','London','Europe',1,true), ('Portugal','Lisbon','Europe',1,true),
  ('Greece','Athens','Europe',1,true), ('Ireland','Dublin','Europe',1,true), ('Norway','Oslo','Europe',1,true),
  ('Sweden','Stockholm','Europe',1,true), ('Poland','Warsaw','Europe',1,true), ('Austria','Vienna','Europe',1,true),
  ('Belgium','Brussels','Europe',2,true), ('Denmark','Copenhagen','Europe',1,true), ('Finland','Helsinki','Europe',2,true),
  ('Hungary','Budapest','Europe',2,true), ('Czechia','Prague','Europe',2,true), ('Switzerland','Bern','Europe',2,true),
  ('Romania','Bucharest','Europe',2,true), ('Ukraine','Kyiv','Europe',2,true), ('Croatia','Zagreb','Europe',2,true),
  ('Serbia','Belgrade','Europe',2,true), ('Bulgaria','Sofia','Europe',2,true), ('Iceland','Reykjavik','Europe',2,true),
  ('Slovakia','Bratislava','Europe',3,true), ('Slovenia','Ljubljana','Europe',3,true), ('Estonia','Tallinn','Europe',3,true),
  ('Latvia','Riga','Europe',3,true), ('Lithuania','Vilnius','Europe',3,true), ('Albania','Tirana','Europe',3,true),
  ('North Macedonia','Skopje','Europe',3,true), ('Moldova','Chisinau','Europe',3,true), ('Bosnia and Herzegovina','Sarajevo','Europe',3,true),
  ('Malta','Valletta','Europe',3,true), ('Belarus','Minsk','Europe',3,true), ('Liechtenstein','Vaduz','Europe',3,true),
  ('Russia','Moscow','Europe',1,false),
  ('Japan','Tokyo','Asia',1,true), ('China','Beijing','Asia',1,true), ('India','New Delhi','Asia',1,true),
  ('South Korea','Seoul','Asia',1,true), ('Thailand','Bangkok','Asia',1,true), ('the Philippines','Manila','Asia',2,true),
  ('Vietnam','Hanoi','Asia',2,true), ('Pakistan','Islamabad','Asia',2,true), ('Bangladesh','Dhaka','Asia',2,true),
  ('Nepal','Kathmandu','Asia',2,true), ('Saudi Arabia','Riyadh','Asia',2,true), ('Iran','Tehran','Asia',2,true),
  ('Iraq','Baghdad','Asia',2,true), ('Afghanistan','Kabul','Asia',2,true), ('Mongolia','Ulaanbaatar','Asia',3,true),
  ('Malaysia','Kuala Lumpur','Asia',2,true), ('Qatar','Doha','Asia',2,true), ('the United Arab Emirates','Abu Dhabi','Asia',2,true),
  ('Syria','Damascus','Asia',2,true), ('Jordan','Amman','Asia',2,true), ('Lebanon','Beirut','Asia',2,true),
  ('Myanmar','Naypyidaw','Asia',3,true), ('Uzbekistan','Tashkent','Asia',3,true), ('Laos','Vientiane','Asia',3,true),
  ('Cambodia','Phnom Penh','Asia',3,true), ('Bhutan','Thimphu','Asia',3,true), ('Kyrgyzstan','Bishkek','Asia',3,true),
  ('Tajikistan','Dushanbe','Asia',3,true), ('Turkmenistan','Ashgabat','Asia',3,true), ('Oman','Muscat','Asia',3,true),
  ('Bahrain','Manama','Asia',3,true), ('the Maldives','Male','Asia',3,true),
  ('Turkey','Ankara','Asia',2,false), ('Kazakhstan','Astana','Asia',3,false), ('Georgia','Tbilisi','Asia',3,false),
  ('Armenia','Yerevan','Asia',3,false), ('Azerbaijan','Baku','Asia',3,false),
  ('Egypt','Cairo','Africa',1,true), ('Kenya','Nairobi','Africa',1,true), ('Nigeria','Abuja','Africa',2,true),
  ('Morocco','Rabat','Africa',2,true), ('Ethiopia','Addis Ababa','Africa',2,true), ('Ghana','Accra','Africa',2,true),
  ('Algeria','Algiers','Africa',2,true), ('Tunisia','Tunis','Africa',2,true), ('Senegal','Dakar','Africa',2,true),
  ('Uganda','Kampala','Africa',2,true), ('Zimbabwe','Harare','Africa',2,true), ('Angola','Luanda','Africa',3,true),
  ('Mozambique','Maputo','Africa',3,true), ('Madagascar','Antananarivo','Africa',3,true), ('Zambia','Lusaka','Africa',3,true),
  ('Mali','Bamako','Africa',3,true), ('Rwanda','Kigali','Africa',3,true), ('Sudan','Khartoum','Africa',3,true),
  ('Libya','Tripoli','Africa',3,true), ('Cameroon','Yaounde','Africa',3,true), ('Namibia','Windhoek','Africa',3,true),
  ('Botswana','Gaborone','Africa',3,true), ('Niger','Niamey','Africa',3,true),
  ('the United States','Washington, D.C.','North America',1,true), ('Canada','Ottawa','North America',1,true),
  ('Cuba','Havana','North America',2,true), ('Jamaica','Kingston','North America',2,true), ('Costa Rica','San Jose','North America',2,true),
  ('Honduras','Tegucigalpa','North America',3,true), ('Nicaragua','Managua','North America',3,true),
  ('El Salvador','San Salvador','North America',3,true), ('the Dominican Republic','Santo Domingo','North America',3,true),
  ('Haiti','Port-au-Prince','North America',3,true), ('the Bahamas','Nassau','North America',3,true),
  ('Brazil','Brasilia','South America',1,true), ('Argentina','Buenos Aires','South America',1,true), ('Peru','Lima','South America',1,true),
  ('Chile','Santiago','South America',1,true), ('Colombia','Bogota','South America',2,true), ('Venezuela','Caracas','South America',2,true),
  ('Ecuador','Quito','South America',2,true), ('Uruguay','Montevideo','South America',2,true), ('Paraguay','Asuncion','South America',3,true),
  ('Guyana','Georgetown','South America',3,true), ('Suriname','Paramaribo','South America',3,true),
  ('Australia','Canberra','Oceania',1,true), ('New Zealand','Wellington','Oceania',1,true), ('Fiji','Suva','Oceania',3,true),
  ('Papua New Guinea','Port Moresby','Oceania',3,true), ('Samoa','Apia','Oceania',3,true)
on conflict (country) do update set capital = excluded.capital, region = excluded.region, tier = excluded.tier, cont_q = excluded.cont_q;

-- Chemical elements ----------------------------------------------------------

insert into wager_private.elements (num, symbol, name, tier) values
  (1,'H','Hydrogen',1), (2,'He','Helium',1), (3,'Li','Lithium',1), (6,'C','Carbon',1), (7,'N','Nitrogen',1),
  (8,'O','Oxygen',1), (10,'Ne','Neon',1), (12,'Mg','Magnesium',1), (13,'Al','Aluminium',1), (14,'Si','Silicon',1),
  (16,'S','Sulfur',1), (17,'Cl','Chlorine',1), (20,'Ca','Calcium',1), (28,'Ni','Nickel',1), (30,'Zn','Zinc',1), (92,'U','Uranium',1),
  (4,'Be','Beryllium',2), (5,'B','Boron',2), (9,'F','Fluorine',2), (11,'Na','Sodium',2), (15,'P','Phosphorus',2),
  (18,'Ar','Argon',2), (19,'K','Potassium',2), (22,'Ti','Titanium',2), (24,'Cr','Chromium',2), (25,'Mn','Manganese',2),
  (26,'Fe','Iron',2), (27,'Co','Cobalt',2), (29,'Cu','Copper',2), (36,'Kr','Krypton',2), (47,'Ag','Silver',2),
  (50,'Sn','Tin',2), (53,'I','Iodine',2), (54,'Xe','Xenon',2), (78,'Pt','Platinum',2), (79,'Au','Gold',2),
  (80,'Hg','Mercury',2), (82,'Pb','Lead',2), (86,'Rn','Radon',2),
  (23,'V','Vanadium',3), (31,'Ga','Gallium',3), (32,'Ge','Germanium',3), (33,'As','Arsenic',3), (34,'Se','Selenium',3),
  (35,'Br','Bromine',3), (37,'Rb','Rubidium',3), (38,'Sr','Strontium',3), (40,'Zr','Zirconium',3), (42,'Mo','Molybdenum',3),
  (46,'Pd','Palladium',3), (48,'Cd','Cadmium',3), (51,'Sb','Antimony',3), (52,'Te','Tellurium',3), (55,'Cs','Caesium',3),
  (56,'Ba','Barium',3), (74,'W','Tungsten',3), (88,'Ra','Radium',3)
on conflict (num) do update set symbol = excluded.symbol, name = excluded.name, tier = excluded.tier;

-- Trivia bank (id, category, tier, question, answer, three wrong answers) ---------

insert into wager_private.trivia (id, cat, tier, q, a, w) values
  ('sci01','Science',1,'What is the chemical formula for water?','H2O','{CO2,O2,H2O2}'),
  ('sci02','Science',1,'Which gas do plants absorb from the air for photosynthesis?','Carbon dioxide','{Oxygen,Nitrogen,Helium}'),
  ('sci03','Science',1,'What is the boiling point of water at sea level in Celsius?','100 °C','{"90 °C","80 °C","120 °C"}'),
  ('sci04','Science',2,'How many bones are in the typical adult human body?','206','{186,226,256}'),
  ('sci05','Science',1,'Which of these is the hardest natural substance?','Diamond','{Quartz,Granite,Iron}'),
  ('sci06','Science',1,'Which force keeps the planets in orbit around the Sun?','Gravity','{Magnetism,Friction,Inertia}'),
  ('sci07','Science',2,'Which part of a cell contains most of its genetic material?','Nucleus','{Ribosome,Membrane,Cytoplasm}'),
  ('sci08','Science',1,'Which organ pumps blood through the body?','Heart','{Liver,Lungs,Kidneys}'),
  ('sci09','Science',2,'What is the largest organ of the human body?','Skin','{Liver,Brain,Lungs}'),
  ('sci10','Science',2,'Which blood cells carry oxygen around the body?','Red blood cells','{"White blood cells",Platelets,"Plasma cells"}'),
  ('sci11','Science',2,'Roughly how fast does light travel in a vacuum?','300,000 km/s','{"30,000 km/s","3,000 km/s","3,000,000 km/s"}'),
  ('sci12','Science',2,'What is the pH of pure water at 25 °C?','7','{0,5,14}'),
  ('sci13','Science',2,'What is the most abundant gas in Earth''s atmosphere?','Nitrogen','{Oxygen,"Carbon dioxide",Argon}'),
  ('sci14','Science',1,'Sound cannot travel through which of these?','A vacuum','{Water,Steel,Air}'),
  ('sci15','Science',2,'Which unit measures electrical resistance?','Ohm','{Volt,Ampere,Watt}'),
  ('sci16','Science',1,'Who developed the theory of general relativity?','Albert Einstein','{"Isaac Newton","Niels Bohr","Galileo Galilei"}'),
  ('sci17','Science',3,'What is the scientific study of fungi called?','Mycology','{Botany,Entomology,Ornithology}'),
  ('sci18','Science',1,'Which part of the cell is known as its powerhouse?','Mitochondria','{Nucleus,"Golgi apparatus",Chloroplast}'),
  ('sci19','Science',2,'Which vitamin does the skin produce when exposed to sunlight?','Vitamin D','{"Vitamin C","Vitamin A","Vitamin B12"}'),
  ('sci20','Science',3,'Absolute zero is closest to which temperature?','−273 °C','{"−100 °C","−180 °C","−373 °C"}'),
  ('sci21','Science',3,'What is the main component of natural gas?','Methane','{Propane,Butane,Ethanol}'),
  ('sci22','Science',3,'Which bonds hold the two strands of a DNA double helix together?','Hydrogen bonds','{"Ionic bonds","Metallic bonds","Peptide bonds"}'),
  ('sci23','Science',2,'Who is credited with discovering penicillin in 1928?','Alexander Fleming','{"Louis Pasteur","Marie Curie","Joseph Lister"}'),
  ('sci24','Science',2,'NaCl is the chemical formula of which everyday substance?','Table salt','{"Baking soda",Vinegar,Chalk}'),
  ('sci25','Science',1,'Who formulated the three laws of motion?','Isaac Newton','{"Galileo Galilei","Johannes Kepler","Albert Einstein"}'),
  ('sci26','Science',2,'How many chromosomes do humans typically have?','46','{23,44,48}'),
  ('sci27','Science',1,'Which particle carries a negative electric charge?','Electron','{Proton,Neutron,Photon}'),
  ('sci28','Science',2,'At what temperature does water freeze in Fahrenheit?','32 °F','{"0 °F","12 °F","100 °F"}'),
  ('spa01','Space',1,'Which planet is known as the Red Planet?','Mars','{Venus,Jupiter,Mercury}'),
  ('spa02','Space',1,'What is the largest planet in our solar system?','Jupiter','{Saturn,Neptune,Earth}'),
  ('spa03','Space',1,'Which planet is closest to the Sun?','Mercury','{Venus,Mars,Earth}'),
  ('spa04','Space',1,'Which planet is famous for its bright, wide ring system?','Saturn','{Jupiter,Uranus,Neptune}'),
  ('spa05','Space',1,'In which year did humans first land on the Moon?','1969','{1965,1972,1959}'),
  ('spa06','Space',1,'Who was the first person to walk on the Moon?','Neil Armstrong','{"Buzz Aldrin","Yuri Gagarin","John Glenn"}'),
  ('spa07','Space',2,'Who was the first human to travel into space?','Yuri Gagarin','{"Neil Armstrong","Alan Shepard","Valentina Tereshkova"}'),
  ('spa08','Space',1,'What is the name of the galaxy that contains our solar system?','The Milky Way','{Andromeda,Triangulum,Sombrero}'),
  ('spa09','Space',2,'Which planet has the hottest average surface temperature?','Venus','{Mercury,Mars,Jupiter}'),
  ('spa10','Space',2,'About how long does sunlight take to reach Earth?','About 8 minutes','{"About 8 seconds","About 1 hour","About 1 day"}'),
  ('spa11','Space',3,'What is the largest moon of Saturn?','Titan','{Europa,Ganymede,Io}'),
  ('spa12','Space',3,'Which is the largest moon in the solar system?','Ganymede','{Titan,Callisto,Europa}'),
  ('spa13','Space',1,'How many planets are in our solar system?','8','{7,9,10}'),
  ('spa14','Space',3,'Which planet spins on its side, with an axial tilt of about 98°?','Uranus','{Neptune,Saturn,Venus}'),
  ('spa15','Space',2,'What was the first artificial satellite to orbit Earth?','Sputnik 1','{"Explorer 1","Vostok 1",Telstar}'),
  ('spa16','Space',2,'Which space telescope launched in 2021 to observe mainly in infrared?','James Webb Space Telescope','{"Hubble Space Telescope","Kepler Space Telescope","Chandra X-ray Observatory"}'),
  ('spa17','Space',3,'What is the boundary around a black hole beyond which nothing can escape?','Event horizon','{"Photon sphere",Singularity,"Accretion disk"}'),
  ('his01','History',1,'In which year did World War II end?','1945','{1944,1946,1939}'),
  ('his02','History',1,'Who was the first President of the United States?','George Washington','{"Thomas Jefferson","Abraham Lincoln","John Adams"}'),
  ('his03','History',1,'Which ancient civilization built the pyramids of Giza?','The ancient Egyptians','{"The Romans","The Greeks","The Maya"}'),
  ('his04','History',2,'In which year did the Berlin Wall fall?','1989','{1991,1985,1979}'),
  ('his05','History',3,'The Titanic sailed from Southampton. Which city was its final destination?','New York','{Boston,Halifax,Liverpool}'),
  ('his06','History',2,'In which year did the Titanic sink?','1912','{1905,1915,1921}'),
  ('his07','History',2,'Who was the first woman to win a Nobel Prize?','Marie Curie','{"Rosalind Franklin","Ada Lovelace","Florence Nightingale"}'),
  ('his08','History',3,'In which year was the Magna Carta sealed?','1215','{1066,1315,1492}'),
  ('his09','History',2,'Who was the British Prime Minister for most of World War II?','Winston Churchill','{"Neville Chamberlain","Clement Attlee","Anthony Eden"}'),
  ('his10','History',2,'In which country did the Renaissance begin?','Italy','{France,England,Spain}'),
  ('his11','History',2,'Whose expedition made the first circumnavigation of the globe (completed after his death)?','Ferdinand Magellan','{"Christopher Columbus","Vasco da Gama","James Cook"}'),
  ('his12','History',1,'In which year did Christopher Columbus first reach the Americas?','1492','{1488,1500,1519}'),
  ('his13','History',2,'Which Roman city was buried by the eruption of Mount Vesuvius in 79 AD?','Pompeii','{Athens,Carthage,Troy}'),
  ('his14','History',2,'Who wrote the first draft of the US Declaration of Independence?','Thomas Jefferson','{"Benjamin Franklin","John Adams","George Washington"}'),
  ('his15','History',2,'In which year did the French Revolution begin?','1789','{1776,1799,1815}'),
  ('his16','History',2,'Which civilization built the citadel of Machu Picchu?','The Inca','{"The Aztecs","The Maya","The Olmecs"}'),
  ('his17','History',3,'Who was the first emperor of a unified China?','Qin Shi Huang','{"Kublai Khan","Sun Yat-sen","Liu Bang"}'),
  ('his18','History',1,'The Cold War was mainly a rivalry between the USA and which country?','The Soviet Union','{China,Germany,"The United Kingdom"}'),
  ('his19','History',1,'Which country gave the Statue of Liberty to the United States?','France','{"The United Kingdom",Spain,Italy}'),
  ('his20','History',3,'Who was known as the "Maid of Orleans"?','Joan of Arc','{"Marie Antoinette","Catherine de Medici","Eleanor of Aquitaine"}'),
  ('his21','History',2,'In which year was the Battle of Hastings fought?','1066','{1215,1415,966}'),
  ('his22','History',2,'Which ship carried the Pilgrims to North America in 1620?','Mayflower','{"Santa Maria",Endeavour,Beagle}'),
  ('his23','History',1,'Nelson Mandela became president of which country?','South Africa','{Kenya,Nigeria,Zimbabwe}'),
  ('his24','History',3,'Which Wonder of the Ancient World stood in Alexandria, Egypt?','The Lighthouse of Alexandria','{"The Colossus of Rhodes","The Hanging Gardens","The Temple of Artemis"}'),
  ('geo01','Geography',1,'What is the longest river in Africa?','The Nile','{"The Congo","The Niger","The Zambezi"}'),
  ('geo02','Geography',1,'What is the largest ocean on Earth?','The Pacific','{"The Atlantic","The Indian","The Arctic"}'),
  ('geo03','Geography',3,'Including polar regions, what is the largest desert on Earth?','The Antarctic Desert','{"The Sahara","The Arabian Desert","The Gobi"}'),
  ('geo04','Geography',1,'What is the largest hot desert in the world?','The Sahara','{"The Kalahari","The Gobi","The Mojave"}'),
  ('geo05','Geography',2,'Mount Everest lies on the border between Nepal and which country?','China','{India,Bhutan,Pakistan}'),
  ('geo06','Geography',1,'What is the smallest country in the world by area?','Vatican City','{Monaco,"San Marino",Liechtenstein}'),
  ('geo07','Geography',1,'What is the largest country in the world by area?','Russia','{Canada,China,"The United States"}'),
  ('geo08','Geography',3,'Which river flows through Baghdad?','The Tigris','{"The Euphrates","The Jordan","The Nile"}'),
  ('geo09','Geography',2,'Which continent has the most countries?','Africa','{Asia,Europe,"South America"}'),
  ('geo10','Geography',2,'Lake Titicaca lies on the border of Peru and which country?','Bolivia','{Chile,Ecuador,Argentina}'),
  ('geo11','Geography',2,'In which ocean trench is the deepest known point on Earth?','The Mariana Trench','{"The Puerto Rico Trench","The Java Trench","The Tonga Trench"}'),
  ('geo12','Geography',2,'Which mountain range is conventionally used as the boundary between Europe and Asia?','The Ural Mountains','{"The Alps","The Carpathians","The Himalayas"}'),
  ('geo13','Geography',3,'Which African country was historically known as Abyssinia?','Ethiopia','{Eritrea,Somalia,Sudan}'),
  ('geo14','Geography',2,'What is the highest mountain in Africa?','Kilimanjaro','{"Mount Kenya","Mount Stanley","Ras Dashen"}'),
  ('geo15','Geography',2,'Which strait separates Europe from Africa?','The Strait of Gibraltar','{"The Bosphorus","The Strait of Hormuz","The Bering Strait"}'),
  ('geo16','Geography',1,'Which US state is the largest by area?','Alaska','{Texas,California,Montana}'),
  ('geo17','Geography',1,'Most of the Amazon rainforest lies in which country?','Brazil','{Peru,Colombia,Venezuela}'),
  ('geo18','Geography',2,'Which river flows through Vienna, Budapest and Belgrade?','The Danube','{"The Rhine","The Elbe","The Vistula"}'),
  ('geo19','Geography',1,'What is the name of the line of 0° latitude?','The Equator','{"The Prime Meridian","The Tropic of Cancer","The International Date Line"}'),
  ('geo20','Geography',2,'Patagonia is a region shared by Chile and which other country?','Argentina','{Peru,Uruguay,Bolivia}'),
  ('geo21','Geography',2,'In which country are the ancient ruins of Petra?','Jordan','{Egypt,Lebanon,Syria}'),
  ('geo22','Geography',1,'Which salt lake is so dense that swimmers float easily?','The Dead Sea','{"The Red Sea","The Black Sea","Lake Superior"}'),
  ('geo23','Geography',2,'What is the largest island in the world that is not a continent?','Greenland','{"New Guinea",Borneo,Madagascar}'),
  ('art01','Arts',1,'Who painted the Mona Lisa?','Leonardo da Vinci','{Michelangelo,Raphael,"Vincent van Gogh"}'),
  ('art02','Arts',1,'Who wrote "Romeo and Juliet"?','William Shakespeare','{"Charles Dickens","Jane Austen","Christopher Marlowe"}'),
  ('art03','Arts',1,'Who painted "The Starry Night"?','Vincent van Gogh','{"Claude Monet","Pablo Picasso","Salvador Dali"}'),
  ('art04','Arts',2,'Who wrote the novel "Pride and Prejudice"?','Jane Austen','{"Charlotte Bronte","Emily Bronte","Mary Shelley"}'),
  ('art05','Arts',2,'Who composed the "Moonlight Sonata"?','Ludwig van Beethoven','{"Wolfgang Amadeus Mozart","Johann Sebastian Bach","Frederic Chopin"}'),
  ('art06','Arts',2,'Who sculpted the marble statue of David displayed in Florence?','Michelangelo','{Donatello,Bernini,Rodin}'),
  ('art07','Arts',2,'Who wrote the novel "Nineteen Eighty-Four"?','George Orwell','{"Aldous Huxley","Ray Bradbury","H. G. Wells"}'),
  ('art08','Arts',2,'Which ancient Greek poet is traditionally credited with the Iliad and the Odyssey?','Homer','{Sophocles,Plato,Virgil}'),
  ('art09','Arts',2,'Who wrote "Don Quixote"?','Miguel de Cervantes','{"Gabriel Garcia Marquez","Lope de Vega","Jorge Luis Borges"}'),
  ('art10','Arts',2,'Who painted the ceiling of the Sistine Chapel?','Michelangelo','{Raphael,"Leonardo da Vinci",Botticelli}'),
  ('art11','Arts',2,'Claude Monet is a leading figure of which art movement?','Impressionism','{Cubism,Surrealism,Baroque}'),
  ('art12','Arts',2,'Who wrote "War and Peace"?','Leo Tolstoy','{"Fyodor Dostoevsky","Anton Chekhov","Ivan Turgenev"}'),
  ('art13','Arts',2,'Pablo Picasso co-founded which art movement?','Cubism','{Impressionism,"Pop Art",Dadaism}'),
  ('art14','Arts',2,'Who composed "The Four Seasons"?','Antonio Vivaldi','{"Johann Sebastian Bach","George Frideric Handel","Joseph Haydn"}'),
  ('art15','Arts',2,'Who wrote the novel "Frankenstein", first published in 1818?','Mary Shelley','{"Bram Stoker","Edgar Allan Poe","Robert Louis Stevenson"}'),
  ('art16','Arts',3,'Which Dutch artist painted "Girl with a Pearl Earring"?','Johannes Vermeer','{Rembrandt,"Frans Hals","Vincent van Gogh"}'),
  ('art17','Arts',1,'How many strings does a standard violin have?','4','{5,6,3}'),
  ('art18','Arts',2,'How many keys does a standard modern piano have?','88','{76,96,104}'),
  ('art19','Arts',3,'Who wrote "The Divine Comedy"?','Dante Alighieri','{Petrarch,Boccaccio,Virgil}'),
  ('art20','Arts',3,'Which playwright wrote "Waiting for Godot"?','Samuel Beckett','{"Harold Pinter","Arthur Miller","Tennessee Williams"}'),
  ('art21','Arts',3,'Who wrote "One Hundred Years of Solitude"?','Gabriel Garcia Marquez','{"Isabel Allende","Mario Vargas Llosa","Pablo Neruda"}'),
  ('art22','Arts',2,'Who painted "The Persistence of Memory", with its melting clocks?','Salvador Dali','{"Rene Magritte","Joan Miro","Max Ernst"}'),
  ('art23','Arts',2,'Which artist painted "The Scream"?','Edvard Munch','{"Gustav Klimt","Egon Schiele","Wassily Kandinsky"}'),
  ('art24','Arts',2,'How many different notes are in a major scale, not counting the repeated octave?','7','{5,8,12}'),
  ('spo01','Sport',1,'How many players does each soccer team have on the field?','11','{10,9,12}'),
  ('spo02','Sport',1,'How many rings are on the Olympic flag?','5','{4,6,7}'),
  ('spo03','Sport',1,'In which sport would you perform a slam dunk?','Basketball','{Volleyball,Tennis,Handball}'),
  ('spo04','Sport',2,'How many points is a touchdown worth in American football?','6','{7,3,5}'),
  ('spo05','Sport',1,'In tennis, what is a score of zero called?','Love','{Nil,Duck,Blank}'),
  ('spo06','Sport',2,'How long is a marathon?','42.195 km','{"26.2 km","40 km","50 km"}'),
  ('spo07','Sport',1,'How many players does a basketball team have on the court?','5','{6,7,4}'),
  ('spo08','Sport',2,'In which sport is the Stanley Cup awarded?','Ice hockey','{Baseball,Basketball,"American football"}'),
  ('spo09','Sport',1,'How many holes are played in a standard round of golf?','18','{9,12,21}'),
  ('spo10','Sport',2,'Which country hosted the first modern Olympic Games in 1896?','Greece','{France,"The United Kingdom","The United States"}'),
  ('spo11','Sport',2,'In cricket, how many legal balls make up a standard over?','6','{5,8,10}'),
  ('spo12','Sport',3,'What is the highest score possible with a single dart?','60','{50,100,25}'),
  ('spo13','Sport',1,'How many squares are on a chessboard?','64','{49,81,100}'),
  ('spo14','Sport',1,'In chess, which piece moves only diagonally?','Bishop','{Rook,Knight,King}'),
  ('spo15','Sport',1,'How often are the Summer Olympic Games normally held?','Every 4 years','{"Every 2 years","Every 3 years","Every 5 years"}'),
  ('spo16','Sport',1,'In baseball, how many strikes make a strikeout?','3','{2,4,5}'),
  ('spo17','Sport',1,'In which sport do players hit a shuttlecock?','Badminton','{Squash,"Table tennis",Lacrosse}'),
  ('spo18','Sport',3,'How many players are on the field for each side in rugby union?','15','{13,11,12}'),
  ('spo19','Sport',1,'In bowling, what is knocking down all ten pins with the first ball called?','A strike','{"A spare","A split","A turkey"}'),
  ('nat01','Nature',1,'What is the largest animal on Earth?','The blue whale','{"The African elephant","The giraffe","The sperm whale"}'),
  ('nat02','Nature',1,'What is the fastest land animal?','The cheetah','{"The lion","The pronghorn","The greyhound"}'),
  ('nat03','Nature',1,'How many legs does a spider have?','8','{6,10,12}'),
  ('nat04','Nature',2,'How many hearts does an octopus have?','3','{1,2,4}'),
  ('nat05','Nature',2,'Which bird can fly backwards?','Hummingbird','{Swallow,Kingfisher,Sparrow}'),
  ('nat06','Nature',1,'What is a group of lions called?','A pride','{"A pack","A herd","A flock"}'),
  ('nat07','Nature',1,'Which animal is the tallest in the world?','Giraffe','{Elephant,Ostrich,Moose}'),
  ('nat08','Nature',2,'Bees make honey mainly from which part of flowers?','Nectar','{Pollen,Sap,Dew}'),
  ('nat09','Nature',2,'What is the largest species of shark?','Whale shark','{"Great white shark","Basking shark","Tiger shark"}'),
  ('nat10','Nature',2,'Which is the only mammal capable of true sustained flight?','Bat','{"Flying squirrel","Sugar glider",Colugo}'),
  ('nat11','Nature',1,'How many chambers does the human heart have?','4','{2,3,6}'),
  ('nat12','Nature',1,'What is a baby kangaroo called?','Joey','{Kid,Cub,Calf}'),
  ('nat13','Nature',1,'Which tree produces acorns?','Oak','{Maple,Pine,Birch}'),
  ('nat14','Nature',1,'What makes up most of a giant panda''s diet?','Bamboo','{Eucalyptus,Fish,Berries}'),
  ('nat15','Nature',2,'What kind of animal is a Komodo dragon?','A lizard','{"A snake","A crocodile","A turtle"}'),
  ('nat16','Nature',2,'Most penguin species live in which hemisphere?','Southern','{Northern,Eastern,Western}'),
  ('nat17','Nature',1,'How many legs does an insect have?','6','{8,4,10}'),
  ('nat18','Nature',1,'What is the process by which a caterpillar becomes a butterfly?','Metamorphosis','{Photosynthesis,Mitosis,Hibernation}'),
  ('nat19','Nature',2,'What is the tallest living bird?','Ostrich','{Emu,Albatross,Cassowary}'),
  ('nat20','Nature',1,'Which part of a plant carries out most photosynthesis?','The leaves','{"The roots","The stem","The flowers"}'),
  ('nat21','Nature',1,'Which animal is nicknamed the "ship of the desert"?','Camel','{Horse,Donkey,Llama}'),
  ('nat22','Nature',3,'Coral reefs are built by tiny animals called what?','Polyps','{Plankton,Krill,Sponges}'),
  ('tec01','Technology',1,'What does "CPU" stand for?','Central Processing Unit','{"Computer Personal Unit","Central Program Utility","Core Processing Unit"}'),
  ('tec02','Technology',2,'What does "HTTP" stand for?','Hypertext Transfer Protocol','{"High Transfer Text Protocol","Hyperlink Text Transfer Program","Host Transfer Type Protocol"}'),
  ('tec03','Technology',2,'Who is often credited as the first computer programmer?','Ada Lovelace','{"Charles Babbage","Alan Turing","Grace Hopper"}'),
  ('tec04','Technology',1,'How many bits are in a byte?','8','{4,16,10}'),
  ('tec05','Technology',1,'What does "RAM" stand for?','Random Access Memory','{"Read Access Memory","Rapid Action Memory","Run Allocation Memory"}'),
  ('tec06','Technology',1,'Which company makes the iPhone?','Apple','{Samsung,Nokia,Google}'),
  ('tec07','Technology',2,'What is the decimal number 5 written in binary?','101','{110,111,100}'),
  ('tec08','Technology',2,'Who invented the World Wide Web?','Tim Berners-Lee','{"Vint Cerf","Bill Gates","Steve Jobs"}'),
  ('tec09','Technology',2,'The "imitation game" test of machine intelligence is named after whom?','Alan Turing','{"John von Neumann","Claude Shannon","Marvin Minsky"}'),
  ('tec10','Technology',2,'What does "URL" stand for?','Uniform Resource Locator','{"Universal Reference Link","Unified Resource Line","User Resource Locator"}'),
  ('tec11','Technology',3,'What is the hexadecimal number FF in decimal?','255','{256,16,15}'),
  ('tec12','Technology',2,'Which language is used to style web pages?','CSS','{HTML,Python,SQL}'),
  ('tec13','Technology',1,'Who received the first US patent for the telephone in 1876?','Alexander Graham Bell','{"Thomas Edison","Nikola Tesla","Guglielmo Marconi"}'),
  ('tec14','Technology',1,'What does "GPS" stand for?','Global Positioning System','{"General Positioning Service","Global Path Satellite","Geo Position Signal"}'),
  ('tec15','Technology',3,'Which data structure works on a "last in, first out" basis?','Stack','{Queue,Tree,"Hash table"}'),
  ('tec16','Technology',2,'In which year was the first iPhone released?','2007','{2005,2008,2010}'),
  ('tec17','Technology',3,'Which 1993 browser helped popularize the graphical web?','Mosaic','{"Netscape Navigator","Internet Explorer",Opera}'),
  ('foo01','Food',1,'Sushi originated in which country?','Japan','{China,Korea,Thailand}'),
  ('foo02','Food',1,'What is the main ingredient of guacamole?','Avocado','{Tomato,Pea,Cucumber}'),
  ('foo03','Food',2,'Which spice is the most expensive by weight?','Saffron','{Vanilla,Cardamom,Cinnamon}'),
  ('foo04','Food',1,'Tofu is made from which beans?','Soybeans','{Chickpeas,"Kidney beans","Black beans"}'),
  ('foo05','Food',1,'Parmesan cheese comes from which country?','Italy','{France,Switzerland,Spain}'),
  ('foo06','Food',2,'Which nut is the main ingredient of marzipan?','Almond','{Walnut,Cashew,Hazelnut}'),
  ('foo07','Food',3,'Which pasta is shaped like grains of rice?','Orzo','{Penne,Farfalle,Fusilli}'),
  ('foo08','Food',1,'Granny Smith and Fuji are varieties of which fruit?','Apple','{Pear,Plum,Peach}'),
  ('foo09','Food',1,'Hummus is made mainly from which legume?','Chickpeas','{Lentils,"Black beans",Peas}'),
  ('foo10','Food',1,'Paella is a traditional dish from which country?','Spain','{Portugal,Mexico,Italy}'),
  ('foo11','Food',2,'Traditional miso paste is made mainly from what?','Fermented soybeans','{"Rice vinegar",Seaweed,"Dried fish"}'),
  ('wor01','Language',1,'How many letters are in the English alphabet?','26','{24,25,28}'),
  ('wor02','Language',1,'What is the plural of "mouse" (the animal)?','Mice','{Mouses,Meese,Mices}'),
  ('wor03','Language',1,'Which word means the same as "rapid"?','Swift','{Slow,Steady,Silent}'),
  ('wor04','Language',1,'Which word is the opposite of "ancient"?','Modern','{Old,Antique,Historic}'),
  ('wor05','Language',2,'What is a word that reads the same forwards and backwards called?','A palindrome','{"An anagram","A homophone","An acronym"}'),
  ('wor06','Language',1,'"Bonjour" means hello in which language?','French','{Spanish,Italian,Portuguese}'),
  ('wor07','Language',2,'Which language has the most native speakers in the world?','Mandarin Chinese','{English,Spanish,Hindi}'),
  ('wor08','Language',1,'What is the official language of Brazil?','Portuguese','{Spanish,French,English}'),
  ('wor09','Language',2,'A word made by rearranging the letters of another word is called what?','An anagram','{"A palindrome","A synonym","A homonym"}'),
  ('wor10','Language',1,'In which language does "gracias" mean thank you?','Spanish','{Italian,Portuguese,French}'),
  ('wor11','Language',1,'Which punctuation mark shows possession in English?','Apostrophe','{Comma,Colon,Hyphen}'),
  ('wor12','Language',1,'What does the prefix "micro-" mean?','Small','{Large,Many,Fast}'),
  ('wor13','Language',2,'How many of the vowels a, e, i, o and u appear in the word "education"?','5','{4,3,6}'),
  ('wor14','Language',1,'"Danke" means thank you in which language?','German','{Dutch,Swedish,Danish}'),
  ('mat01','Math',1,'What is pi to two decimal places?','3.14','{3.12,3.16,3.41}'),
  ('mat02','Math',1,'How many sides does a hexagon have?','6','{5,7,8}'),
  ('mat03','Math',2,'What is the square root of 169?','13','{12,14,17}'),
  ('mat04','Math',1,'What do the interior angles of a triangle add up to?','180°','{90°,270°,360°}'),
  ('mat05','Math',1,'What is the smallest prime number?','2','{1,3,0}'),
  ('mat06','Math',2,'What is 2 to the power of 10?','1024','{1000,2048,512}'),
  ('mat07','Math',2,'How many sides does a dodecagon have?','12','{10,11,20}'),
  ('mat08','Math',1,'What is the Roman numeral for 50?','L','{C,D,X}'),
  ('mat09','Math',2,'What is the Roman numeral for 500?','D','{M,C,L}'),
  ('mat10','Math',2,'What is the next prime number after 31?','37','{33,35,39}'),
  ('mat11','Math',3,'What do the interior angles of a hexagon add up to?','720°','{540°,900°,360°}'),
  ('mat12','Math',2,'How many edges does a cube have?','12','{8,6,24}'),
  ('mat13','Math',1,'What is 15% of 200?','30','{15,20,35}'),
  ('mat14','Math',1,'What is an eight-sided polygon called?','Octagon','{Heptagon,Nonagon,Decagon}'),
  ('mat15','Math',1,'How many zeros are in one million?','6','{5,7,9}'),
  ('mat16','Math',2,'What is the cube root of 27?','3','{9,6,4}')
on conflict (id) do update set cat = excluded.cat, tier = excluded.tier, q = excluded.q, a = excluded.a, w = excluded.w;
