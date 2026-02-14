// VERSI UNTUK TESTING LOKAL - JANGAN PUSH KE GITHUB!
require('dotenv').config();

const { Client, GatewayIntentBits } = require('discord.js');
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus } = require('@discordjs/voice');
const play = require('play-dl');

// Inisialisasi client Discord
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

// Queue untuk menyimpan lagu
const queue = new Map();

// Fungsi untuk memutar musik
async function playMusic(guild, song) {
    const serverQueue = queue.get(guild.id);
    
    if (!song) {
        serverQueue.voiceConnection.destroy();
        queue.delete(guild.id);
        return;
    }

    try {
        const stream = await play.stream(song.url);
        const resource = createAudioResource(stream.stream, {
            inputType: stream.type
        });

        serverQueue.player.play(resource);

        serverQueue.player.on(AudioPlayerStatus.Idle, () => {
            serverQueue.songs.shift();
            playMusic(guild, serverQueue.songs[0]);
        });

        serverQueue.player.on('error', error => {
            console.error('Error:', error);
            serverQueue.songs.shift();
            playMusic(guild, serverQueue.songs[0]);
        });

        serverQueue.textChannel.send(`🎵 Sekarang memutar: **${song.title}**`);
    } catch (error) {
        console.error(error);
        serverQueue.textChannel.send('❌ Terjadi kesalahan saat memutar lagu!');
        serverQueue.songs.shift();
        playMusic(guild, serverQueue.songs[0]);
    }
}

// Event: Bot siap
client.on('ready', () => {
    console.log(`✅ Bot ${client.user.tag} sudah online!`);
    client.user.setActivity('🎵 Music 24/7', { type: 'LISTENING' });
});

// Event: Menerima pesan
client.on('messageCreate', async message => {
    if (message.author.bot) return;
    if (!message.content.startsWith('!')) return;

    const args = message.content.slice(1).trim().split(/ +/);
    const command = args.shift().toLowerCase();

    // Command: !play
    if (command === 'play') {
        if (!message.member.voice.channel) {
            return message.reply('❌ Kamu harus berada di voice channel!');
        }

        if (!args.length) {
            return message.reply('❌ Berikan URL atau nama lagu!\nContoh: `!play https://youtube.com/watch?v=...` atau `!play despacito`');
        }

        const voiceChannel = message.member.voice.channel;

        let song;

        try {
            // Search di YouTube
            const searchResult = await play.search(args.join(' '), { limit: 1 });
            if (!searchResult || searchResult.length === 0) {
                return message.reply('❌ Lagu tidak ditemukan!');
            }
            song = {
                title: searchResult[0].title,
                url: searchResult[0].url
            };
        } catch (error) {
            console.error(error);
            return message.reply('❌ Terjadi kesalahan saat mencari lagu!');
        }

        const serverQueue = queue.get(message.guild.id);

        if (!serverQueue) {
            const queueConstruct = {
                textChannel: message.channel,
                voiceChannel: voiceChannel,
                voiceConnection: null,
                player: createAudioPlayer(),
                songs: [],
                volume: 5,
                playing: true
            };

            queue.set(message.guild.id, queueConstruct);
            queueConstruct.songs.push(song);

            try {
                const connection = joinVoiceChannel({
                    channelId: voiceChannel.id,
                    guildId: message.guild.id,
                    adapterCreator: message.guild.voiceAdapterCreator
                });

                connection.subscribe(queueConstruct.player);
                queueConstruct.voiceConnection = connection;
                
                message.reply(`✅ Bergabung ke **${voiceChannel.name}**`);
                playMusic(message.guild, queueConstruct.songs[0]);
            } catch (err) {
                console.error(err);
                queue.delete(message.guild.id);
                return message.reply('❌ Tidak bisa bergabung ke voice channel!');
            }
        } else {
            serverQueue.songs.push(song);
            return message.reply(`✅ **${song.title}** ditambahkan ke queue!`);
        }
    }

    // Command: !skip
    if (command === 'skip') {
        const serverQueue = queue.get(message.guild.id);
        if (!serverQueue) return message.reply('❌ Tidak ada lagu yang sedang diputar!');
        serverQueue.player.stop();
        message.reply('⏭️ Lagu di-skip!');
    }

    // Command: !stop
    if (command === 'stop') {
        const serverQueue = queue.get(message.guild.id);
        if (!serverQueue) return message.reply('❌ Tidak ada lagu yang sedang diputar!');
        serverQueue.songs = [];
        serverQueue.player.stop();
        serverQueue.voiceConnection.destroy();
        queue.delete(message.guild.id);
        message.reply('⏹️ Musik dihentikan dan bot keluar dari voice channel!');
    }

    // Command: !queue
    if (command === 'queue') {
        const serverQueue = queue.get(message.guild.id);
        if (!serverQueue || serverQueue.songs.length === 0) {
            return message.reply('❌ Queue kosong!');
        }
        
        let queueList = '📝 **Queue:**\n';
        serverQueue.songs.slice(0, 10).forEach((song, index) => {
            queueList += `${index + 1}. ${song.title}\n`;
        });
        
        if (serverQueue.songs.length > 10) {
            queueList += `\n...dan ${serverQueue.songs.length - 10} lagu lainnya`;
        }
        
        message.reply(queueList);
    }

    // Command: !help
    if (command === 'help') {
        const helpMessage = `
📖 **Daftar Command Bot Musik 24/7:**

\`!play <nama lagu>\` - Memutar lagu dari YouTube
\`!skip\` - Skip lagu yang sedang diputar
\`!stop\` - Stop musik dan keluar dari voice channel
\`!queue\` - Lihat daftar lagu dalam queue
\`!help\` - Menampilkan pesan ini

**Contoh:**
\`!play despacito\`
\`!play never gonna give you up\`
\`!play https://youtube.com/watch?v=dQw4w9WgXcQ\`
        `;
        message.reply(helpMessage);
    }
});

// Login bot - HARDCODED TOKEN (UNTUK TESTING LOKAL SAJA!)
// GANTI DENGAN TOKEN ANDA!
client.login(process.env.DISCORD_TOKEN);