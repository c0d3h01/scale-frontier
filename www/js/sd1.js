// Scale Frontier: real system design cases. Training and Easy.
// Facts come from the companies' own postmortems and engineering blogs, or wide public reporting.
// Numbers are rounded the way they were reported. People in the game (Rao and you) are fictional.
// t: traffic types in the battle, main first. spike, flood, retry, hotread, heavy, silent, deploy, cascade.
window.CASES = [
  {
    id: 'train', title: 'First Shift', org: 'Northwind Cloud', year: 'Day 1', tier: 'Training', attack: 'Basics', t: ['spike'], core: 'Checkout API',
    brief: [
      'Welcome to the on-call team at Northwind Cloud. I am Rao, your lead. Every battle after this one is a real outage or scaling story.',
      'Requests flow along the glowing cables from users on the left to your service on the right. Any request that is not served eats your error budget.',
      'Tap an empty square next to a cable to place a part. App servers are your workhorses. Then press Start wave.',
      'Between waves I run a quick design review. Right answers earn budget for more parts.',
    ],
    qs: [
      { q: 'What is latency?', o: ['How long one request takes from start to finish', 'How many servers you run', 'How much data a disk holds', 'How many users signed up today'],
        why: 'Latency is time per request. Throughput is how many requests you finish per second. Good systems watch both.' },
      { q: 'What does an error budget mean?', o: ['The amount of failure you can accept before you break your reliability target', 'Money set aside to fix bugs', 'The number of engineers on call', 'A list of known errors'],
        why: 'If your target is 99.9% of requests succeeding, the 0.1% left over is your error budget. Spend it on shipping, not on outages.' },
    ],
    lessons: ['Every request that is not served costs error budget.', 'Place parts where they cover the most cable.', 'Answer design reviews to earn more budget.'],
  },
  {
    id: 'failwhale', title: 'The Fail Whale', org: 'Twitter', year: '2008', tier: 'Easy', attack: 'Traffic spikes', t: ['spike', 'hotread'], core: 'Timelines',
    brief: [
      'In 2008 Twitter was growing fast and often showed an "over capacity" page: a whale lifted by small birds. People called it the Fail Whale.',
      'The site ran as one Ruby on Rails application. Big live events sent sudden waves of tweets and reads that it could not keep up with.',
      'Over the next few years Twitter moved its busiest paths to separate services on the Java virtual machine and leaned heavily on caching.',
      'By the 2014 World Cup the whale had become rare, even with far more traffic.',
    ],
    qs: [
      { q: 'What does an "over capacity" page tell a user?', o: ['The servers cannot handle every request right now, so some are turned away', 'Their account is blocked', 'The site has shut down for good', 'Their phone is out of storage'],
        why: 'Showing a friendly error for some requests protects the rest. Turning work away on purpose is called load shedding.' },
      { q: 'Why put a cache in front of the database for timelines?', o: ['Many people read the same data, and memory is much faster than the database', 'Caches make data more secure', 'Databases cannot store text', 'Caches remove the need for backups'],
        why: 'Most traffic is reads of popular data. Serving it from memory saves the database for the work only it can do.' },
    ],
    lessons: ['Plan capacity for big live events, not average days.', 'Cache data that many people read.', 'Split the hottest paths out of a monolith first.'],
  },
  {
    id: 'pokemongo', title: 'Fifty Times Over', org: 'Niantic', year: '2016', tier: 'Easy', attack: 'Launch spike', t: ['spike', 'flood'], core: 'Game servers',
    brief: [
      'Pokémon GO launched in July 2016 and became one of the biggest app launches ever.',
      'Google Cloud, which hosted the game, later wrote that player traffic reached about 50 times Niantic\'s target, and about 10 times its worst-case estimate.',
      'Logins and servers struggled for weeks. Niantic rolled the game out country by country while it added capacity.',
      'The game ran on Google\'s managed container service, which let the team grow clusters quickly once they knew the real numbers.',
    ],
    qs: [
      { q: 'Why plan for a "worst case" number at all?', o: ['So you know how much headroom to build and when to scale', 'To make the launch date later', 'Because users like slow apps', 'To lower the cloud bill'],
        why: 'Capacity planning sets a target and a worst case. Pokémon GO went far past both, which shows why fast scaling matters too.' },
      { q: 'Why launch country by country?', o: ['It limits load so you can grow capacity in steps', 'It makes the app smaller', 'It stops all bugs', 'App stores require it'],
        why: 'A staged rollout caps how many users arrive at once and gives you time to learn and scale.' },
    ],
    lessons: ['Real demand can beat your worst case.', 'Elastic infrastructure buys time.', 'Staged launches limit how much can go wrong at once.'],
  },
  {
    id: 'healthcaregov', title: 'Launch Day Lockout', org: 'HealthCare.gov', year: '2013', tier: 'Easy', attack: 'Untested load', t: ['spike', 'heavy'], core: 'Sign-up flow',
    brief: [
      'HealthCare.gov opened on October 1, 2013 for Americans to shop for health insurance.',
      'It buckled on day one. Visitors were about five times what was expected, and notes from the response team later showed just six people enrolled that first day.',
      'Everyone had to create an account before even browsing plans, so every visitor hit the heaviest part of the system at once.',
      'Very little end-to-end load testing had been done. A "tech surge" team later added monitoring and fixed the worst bottlenecks.',
    ],
    qs: [
      { q: 'What is load testing?', o: ['Sending realistic traffic at a system before launch to find its limits', 'Checking that a page has no typos', 'Counting the servers you own', 'Asking users what they think'],
        why: 'Load tests show where things break while you still have time to fix them.' },
      { q: 'Why was making everyone sign up before browsing risky?', o: ['It sent every visitor through the most expensive step', 'It made the site look plain', 'It used too many colours', 'It slowed down the network cables'],
        why: 'Let people browse cheap, cacheable pages first. Only send them to heavy steps when they need them.' },
    ],
    lessons: ['Load test the whole flow before launch.', 'Keep the first step cheap.', 'You cannot fix what you cannot see, so add monitoring early.'],
  },
  {
    id: 'primeday', title: 'Dogs of Prime Day', org: 'Amazon', year: '2018', tier: 'Easy', attack: 'Planned peak', t: ['spike', 'hotread'], core: 'Store front',
    brief: [
      'Prime Day 2018 began on July 16 with many shoppers seeing Amazon\'s error pages, which show photos of staff dogs.',
      'Internal documents reported by CNBC said systems did not scale as planned and engineers had to add server capacity by hand.',
      'Amazon switched to a simpler "fallback" front page and briefly cut off international traffic to protect the rest.',
      'Even so, Amazon said it was its biggest shopping event up to then.',
    ],
    qs: [
      { q: 'What is graceful degradation?', o: ['Turning off nice-to-have features so the core keeps working', 'Slowly deleting old data', 'Lowering image quality forever', 'Shutting the site at night'],
        why: 'A simpler page that loads beats a rich page that fails. Decide ahead of time what you can switch off.' },
      { q: 'For a planned sale, when should you scale up?', o: ['Before it starts, using expected traffic', 'Only after errors appear', 'Never, autoscaling handles everything', 'Halfway through the event'],
        why: 'Autoscaling reacts to load, and reaction takes minutes. For a known peak, pre-scale.' },
    ],
    lessons: ['Pre-scale for planned peaks.', 'Have a lighter fallback ready.', 'Shed some traffic to save the rest.'],
  },
  {
    id: 'psn2014', title: 'Christmas Flood', org: 'PlayStation Network & Xbox Live', year: '2014', tier: 'Easy', attack: 'DDoS', t: ['flood', 'spike'], core: 'Game login',
    brief: [
      'On Christmas Day 2014, PlayStation Network and Xbox Live went down while millions of people tried to set up new consoles.',
      'A group calling itself Lizard Squad claimed a distributed denial of service attack, flooding the services with junk traffic.',
      'Xbox Live recovered within about a day. PlayStation Network took longer.',
      'The busiest day of the year for new sign-ups was also the easiest day to cause pain.',
    ],
    qs: [
      { q: 'What is a distributed denial of service (DDoS) attack?', o: ['Many machines flooding a service with traffic so real users cannot get in', 'Stealing one password', 'A bug in a single app', 'A power cut'],
        why: 'DDoS is about volume. The defence is capacity, filtering and limits, often with a specialist scrubbing service.' },
      { q: 'What does a rate limiter do?', o: ['Caps how many requests one client can make in a period', 'Makes servers faster', 'Encrypts data', 'Backs up the database'],
        why: 'Rate limits stop one noisy client or bot from using up capacity meant for everyone.' },
    ],
    lessons: ['Expect attacks on your busiest days.', 'Rate limit per client.', 'Have DDoS protection in place before you need it.'],
  },
  {
    id: 'githubddos', title: '1.35 Terabits', org: 'GitHub', year: '2018', tier: 'Easy', attack: 'Amplification DDoS', t: ['flood'], core: 'github.com',
    brief: [
      'On February 28, 2018 GitHub was hit by one of the largest DDoS attacks seen up to then, peaking at 1.35 terabits per second.',
      'Attackers abused memcached servers left open on the internet. A tiny spoofed request made each one send a huge reply to GitHub.',
      'GitHub was unreachable for about five minutes, then patchy for a few more.',
      'It moved its traffic through Akamai Prolexic, a scrubbing service that filtered the flood before it reached GitHub.',
    ],
    qs: [
      { q: 'What is an amplification attack?', o: ['A small request makes a third-party server send a much bigger reply to the victim', 'Turning up the volume on a speaker', 'Sending emails to many people', 'Copying a database'],
        why: 'Amplification multiplies an attacker\'s bandwidth using badly configured servers that answer anyone.' },
      { q: 'What does a scrubbing service do?', o: ['Filters attack traffic in a huge network before passing clean traffic on', 'Deletes old logs', 'Cleans data centre floors', 'Removes spam comments'],
        why: 'Scrubbing networks have more capacity than any single target, so they can soak up floods.' },
    ],
    lessons: ['Know how you will reroute traffic in an attack.', 'Never leave internal services open to the internet.', 'Practise the switch so it takes minutes.'],
  },
  {
    id: 'stackoverflow', title: 'A Few Big Servers', org: 'Stack Overflow', year: '2016', tier: 'Easy', attack: 'Scaling up', t: ['heavy', 'hotread'], core: 'Q&A pages',
    brief: [
      'In 2016 Stack Overflow shared its architecture: about 1.3 billion page views a month served from a surprisingly small set of machines.',
      'It ran around nine web servers and a few large SQL Server machines, plus Redis for caching.',
      'The team tuned queries carefully and cached heavily, instead of splitting everything into many small services.',
      'It is a reminder that a well-tuned simple design can go a very long way.',
    ],
    qs: [
      { q: 'What is vertical scaling?', o: ['Making one machine bigger: more CPU, memory or faster disks', 'Adding more machines side by side', 'Moving servers to a taller building', 'Splitting the code into services'],
        why: 'Vertical scaling is simpler but has a ceiling. Horizontal scaling adds machines and has more moving parts.' },
      { q: 'Before splitting a system into many services, what should you do?', o: ['Measure where the real bottleneck is', 'Rewrite it in a new language', 'Buy more domains', 'Turn off logging'],
        why: 'Measure first. Often one slow query or missing cache is the whole problem.' },
    ],
    lessons: ['Measure before you redesign.', 'Big machines plus good caching go far.', 'Simple systems are easier to run.'],
  },
  {
    id: 'whatsapp', title: 'Two Million Connections', org: 'WhatsApp', year: '2012', tier: 'Easy', attack: 'Connection scale', t: ['flood', 'spike'], core: 'Chat servers',
    brief: [
      'In 2012 WhatsApp engineers wrote that they had passed 2 million open connections on a single server.',
      'Their chat system was written in Erlang on FreeBSD. Erlang is built for huge numbers of small, independent processes.',
      'Each phone keeps a long-lived connection to receive messages instantly, so connection count matters more than raw request speed.',
      'A small team ran a service with hundreds of millions of users by squeezing a lot out of each machine.',
    ],
    qs: [
      { q: 'Why does a chat app care so much about open connections?', o: ['Each online phone holds a connection open to get messages right away', 'Connections make messages longer', 'Phones need them to charge', 'They are only used for photos'],
        why: 'Long-lived connections use memory on the server even when idle, so the limit is how many you can hold.' },
      { q: 'What helped WhatsApp handle so many connections per server?', o: ['A runtime built for lots of lightweight processes, and careful tuning', 'Turning off encryption', 'Sending fewer messages', 'Using paper backups'],
        why: 'Choosing tools that fit the workload, then tuning the operating system, multiplied what each machine could do.' },
    ],
    lessons: ['Pick tools that match the workload.', 'Tune the operating system, not just the code.', 'Efficiency lets a small team run a big service.'],
  },
  {
    id: 'gangnam', title: 'The View Counter', org: 'YouTube', year: '2014', tier: 'Easy', attack: 'Number overflow', t: ['silent', 'spike'], core: 'View counter',
    brief: [
      'In December 2014 YouTube said Psy\'s "Gangnam Style" was close to 2,147,483,647 views: the largest number a 32-bit signed integer can hold.',
      'Past that, a 32-bit counter would wrap around to a negative number.',
      'YouTube said it had already upgraded the counter to a 64-bit integer, which can count into the quintillions.',
      'It was a playful post, but the bug it described has broken real systems many times.',
    ],
    qs: [
      { q: 'What happens when a fixed-size number goes past its maximum?', o: ['It can wrap around to a very small or negative value', 'It turns into text', 'The computer adds more memory', 'It stops at the maximum safely every time'],
        why: 'This is called overflow. Pick number sizes with lots of headroom for anything that grows.' },
      { q: 'Which number type gives the most headroom for a growing counter?', o: ['64-bit integer', '8-bit integer', '16-bit integer', '32-bit integer'],
        why: 'A 64-bit counter would take longer than the age of the universe to fill at normal rates.' },
    ],
    lessons: ['Give growing numbers headroom.', 'Silent limits fail all at once.', 'Test with large values, not just small ones.'],
  },
  {
    id: 'teamscert', title: 'Expired Certificate', org: 'Microsoft Teams', year: '2020', tier: 'Easy', attack: 'Expired certificate', t: ['silent', 'spike'], core: 'Teams sign-in',
    brief: [
      'On February 3, 2020, Microsoft Teams stopped working for many users for a few hours.',
      'Microsoft said an authentication certificate had been allowed to expire.',
      'Certificates prove who a server is. Once one expires, clients refuse to trust it, and everything that depends on it fails at once.',
      'It came just as many companies were moving to Teams.',
    ],
    qs: [
      { q: 'Why do expired certificates cause sudden outages?', o: ['Clients stop trusting the server the moment the date passes', 'They slowly slow the server down', 'They fill up the disk', 'They delete user data'],
        why: 'There is no gradual warning in traffic. It works one second and fails the next.' },
      { q: 'Best protection against certificate expiry?', o: ['Automatic renewal plus alerts well before the expiry date', 'A note on the wall', 'Never using certificates', 'Restarting servers daily'],
        why: 'Automate renewal and monitor every certificate\'s expiry date with plenty of warning.' },
    ],
    lessons: ['Automate certificate renewal.', 'Alert weeks before anything expires.', 'Keep an inventory of every certificate.'],
  },
  {
    id: 'o2', title: 'Expired in the Core', org: 'O2 UK', year: '2018', tier: 'Easy', attack: 'Expired certificate', t: ['silent', 'cascade'], core: 'Mobile data',
    brief: [
      'On December 6, 2018, O2 customers in the UK lost mobile data for most of the day. O2 had about 32 million customers then.',
      'The cause was an expired certificate inside software from Ericsson, which supplied O2\'s network equipment.',
      'SoftBank in Japan and other operators using the same software were hit the same day.',
      'One shared dependency failed in many networks at once.',
    ],
    qs: [
      { q: 'Why were several mobile networks hit on the same day?', o: ['They all ran the same vendor software with the same expiring certificate', 'They shared one building', 'They were attacked together', 'They used the same SIM cards'],
        why: 'A shared dependency creates correlated failure. Many independent-looking systems fail together.' },
      { q: 'What should you ask a vendor about their software?', o: ['What expires or has time limits inside it, and how you will be warned', 'What colour the logo is', 'How many offices they have', 'Whether it has a dark mode'],
        why: 'Hidden time bombs live in vendor code too. Ask, and track them as your own.' },
    ],
    lessons: ['Track expiry dates in vendor products too.', 'Shared dependencies fail together.', 'Have a way to roll back quickly.'],
  },
  {
    id: 'delta', title: 'Power Out in Atlanta', org: 'Delta Air Lines', year: '2016', tier: 'Easy', attack: 'Data centre failure', t: ['cascade', 'spike'], core: 'Flight systems',
    brief: [
      'On August 8, 2016, a power control module failed at Delta\'s main data centre in Atlanta.',
      'Delta said about 300 of its roughly 7,000 servers were not connected to backup power, and they went down.',
      'Without them, check-in and crew systems failed. Delta cancelled about 2,000 flights over the next few days.',
      'The backup plan existed on paper, but part of the system was never wired into it.',
    ],
    qs: [
      { q: 'What does a failover test check?', o: ['That systems really keep running when a main part is switched off', 'That screens are bright', 'That users like the colours', 'That the code compiles'],
        why: 'Only a real test shows whether every piece is wired to the backup.' },
      { q: 'Why could 300 of 7,000 servers stop an airline?', o: ['Important systems depended on them, so their failure spread', 'They were the newest ones', 'They held the Wi-Fi password', 'They ran the coffee machines'],
        why: 'A small part can be on the critical path for everything. Map your dependencies.' },
    ],
    lessons: ['Test failover for real.', 'Map critical dependencies.', 'A second data centre only helps if you can switch to it.'],
  },
  {
    id: 'bbd', title: 'Big Billion Day', org: 'Flipkart', year: '2014', tier: 'Easy', attack: 'Sale rush', t: ['spike', 'flood'], core: 'Checkout',
    brief: [
      'Flipkart ran its first Big Billion Day sale on October 6, 2014.',
      'Huge crowds arrived at once. Pages slowed, items showed as sold out within minutes, and some prices changed during the sale.',
      'Founders Sachin and Binny Bansal emailed customers an apology the next day.',
      'Flipkart treated it as a lesson and invested heavily in capacity planning and load testing for later sales.',
    ],
    qs: [
      { q: 'Which number matters most when sizing for a flash sale?', o: ['Peak requests per second in the first minutes', 'Average traffic over a year', 'Number of products in stock', 'Number of employees'],
        why: 'Flash sales concentrate traffic. Size for the peak, not the average.' },
      { q: 'A virtual waiting room during a sale does what?', o: ['Lets users in at a pace the system can handle, in order', 'Plays music while pages load', 'Hides prices', 'Deletes old carts'],
        why: 'Queuing users is fairer and safer than letting everyone in and failing for all.' },
    ],
    lessons: ['Size for the first minutes of a sale.', 'Queue users when you must.', 'Load test with realistic sale traffic.'],
  },
  {
    id: 'fortnite', title: '3.4 Million Players', org: 'Epic Games', year: '2018', tier: 'Easy', attack: 'Database overload', t: ['heavy', 'spike'], core: 'Matchmaking',
    brief: [
      'In February 2018 Fortnite reached 3.4 million players online at once, a new record for the game.',
      'Epic\'s own postmortem said its main database, MongoDB, was overloaded, and several outages followed that week.',
      'Login, matchmaking and account services all leaned on the same busy database.',
      'Epic split load across more database shards and added a login queue so players waited instead of failing.',
    ],
    qs: [
      { q: 'Why did one database slow down login, matchmaking and accounts together?', o: ['They all depended on it, so it was a single bottleneck', 'They used the same colour scheme', 'They ran on phones', 'They shared a domain name'],
        why: 'Shared databases couple services together. When it slows, everything that reads it slows.' },
      { q: 'What does a login queue protect?', o: ['The back end, by letting players in at a safe rate', 'Players\' passwords', 'The game\'s art files', 'Internet speed'],
        why: 'A queue turns an overload into a wait, which is a much better experience than repeated errors.' },
    ],
    lessons: ['Find the shared bottleneck.', 'Queue instead of failing.', 'Shard data before it becomes urgent.'],
  },
  {
    id: 'zoom', title: 'Overnight Growth', org: 'Zoom', year: '2020', tier: 'Easy', attack: 'Sudden growth', t: ['spike', 'hotread'], core: 'Meetings',
    brief: [
      'In December 2019 Zoom had about 10 million daily meeting participants.',
      'By April 2020, as the pandemic moved work and school online, Zoom said it had passed 300 million.',
      'Zoom ran its own data centres but also added large amounts of capacity from cloud providers including Oracle Cloud and AWS.',
      'Being able to add rented capacity quickly helped it keep up with thirty-fold growth.',
    ],
    qs: [
      { q: 'Why use a cloud provider on top of your own data centres?', o: ['You can add capacity in hours instead of months', 'Cloud servers never fail', 'It removes the need for engineers', 'It is always cheaper'],
        why: 'Buying and installing hardware takes months. Cloud capacity can be rented quickly when demand jumps.' },
      { q: 'What do "daily meeting participants" count?', o: ['Each person each time they join a meeting, so one person can count many times', 'Unique people only', 'Paying customers only', 'Servers in use'],
        why: 'Zoom later clarified this. Always check what a metric really measures before you plan around it.' },
    ],
    lessons: ['Keep a way to add capacity fast.', 'Know exactly what your metrics count.', 'Growth can arrive in weeks, not years.'],
  },
  {
    id: 'nyse', title: 'Halted Floor', org: 'New York Stock Exchange', year: '2015', tier: 'Easy', attack: 'Bad software release', t: ['deploy', 'spike'], core: 'Trading',
    brief: [
      'On July 8, 2015, the New York Stock Exchange halted trading for about three and a half hours.',
      'The NYSE said a software update to its trading gateways, released the night before, caused communication problems.',
      'It was not an attack. Trading moved to other exchanges while the NYSE rolled back.',
      'One release touched every gateway at once.',
    ],
    qs: [
      { q: 'What is a canary release?', o: ['Sending a new version to a small slice of traffic first and watching it', 'Releasing at dawn', 'Testing only on yellow screens', 'Shipping without tests'],
        why: 'A canary catches problems while only a few users are affected.' },
      { q: 'What makes a bad release cheap to fix?', o: ['A fast, practised rollback', 'A longer press release', 'More features in the same release', 'Releasing on Fridays'],
        why: 'If you can roll back in minutes, most bad releases are small blips.' },
    ],
    lessons: ['Roll out gradually.', 'Practise rollback.', 'Watch key numbers right after every release.'],
  },
  {
    id: 'hotstar2019', title: '25 Million Viewers', org: 'Hotstar', year: '2019', tier: 'Easy', attack: 'Live event peak', t: ['spike', 'flood'], core: 'Live stream',
    brief: [
      'During the 2019 Cricket World Cup semi-final between India and New Zealand in July 2019, Hotstar reported about 25.3 million people watching at once, a world record then.',
      'Live sport is spiky: viewers rush in when a famous batter walks out and spike again at key moments.',
      'Hotstar engineers have said ordinary autoscaling reacts too slowly for this, so they scaled up ahead of the match based on forecasts.',
      'They also leaned on content delivery networks to serve video near viewers.',
    ],
    qs: [
      { q: 'Why can autoscaling be too slow for live sport?', o: ['New servers take minutes to start, but crowds arrive in seconds', 'Autoscaling only works at night', 'It cannot run on video', 'It costs nothing'],
        why: 'Reactive scaling lags demand. For known events, scale ahead of time.' },
      { q: 'What does a content delivery network (CDN) do for video?', o: ['Serves copies from servers close to viewers so the origin is not overloaded', 'Writes subtitles', 'Encrypts passwords', 'Stores user accounts'],
        why: 'A CDN spreads the heaviest traffic across many locations near users.' },
    ],
    lessons: ['Pre-scale for live events.', 'Push heavy content to the edge.', 'Expect spikes at the big moments.'],
  },
  {
    id: 'tatkal', title: 'The 10 AM Rush', org: 'IRCTC', year: '2014', tier: 'Easy', attack: 'Booking rush and bots', t: ['flood', 'spike'], core: 'Tatkal booking',
    brief: [
      'Indian Railways\' IRCTC site opens Tatkal bookings one day before travel: 10 AM for AC classes and 11 AM for the rest.',
      'Huge numbers of people try to book at the same second, and seats sell out in minutes.',
      'Touts used automated software to book faster than humans, so IRCTC added captchas, limits and rules against such tools over the years.',
      'IRCTC also upgraded its ticketing system several times to handle more bookings per minute.',
    ],
    qs: [
      { q: 'Why do bots make a booking rush worse?', o: ['They send far more requests than people and take capacity meant for real users', 'They book cheaper seats', 'They make trains slower', 'They delete tickets'],
        why: 'Automated clients can flood a system. Limits per user and bot checks protect fairness and capacity.' },
      { q: 'A booking that opens at a fixed time creates what kind of load?', o: ['A sharp spike at that exact moment', 'Steady load all day', 'No load at all', 'Load only at night'],
        why: 'Fixed opening times concentrate traffic into seconds. Design and test for that spike.' },
    ],
    lessons: ['Fixed opening times create spikes.', 'Limit requests per user.', 'Fairness is part of system design.'],
  },
];
