請將自訂車輛喇叭音檔直接放置於本資料夾（public/audio/），遊戲啟動時會自動偵測並隨機輪播（搭配 3D 空間方位感與 0.94 ~ 1.06 隨機音高微調）。

系統會自動偵測以下完整檔名清單（找不到的檔案會靜默略過、不報錯）：
- horn.mp3
- horn.wav
- horn1.mp3, horn2.mp3, horn3.mp3, horn4.mp3, horn5.mp3
- horn1.wav, horn2.wav, horn3.wav, horn4.wav, horn5.wav

若本資料夾內完全沒有上述任何音檔，遊戲將自動回退使用內建 Web Audio 合成喇叭聲。
