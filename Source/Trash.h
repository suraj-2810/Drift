/* A cleanup request can only identify one known Drift component. No request
   accepts a filesystem path, and no fallback permanently removes an item. */
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <limits.h>
#include <sys/stat.h>
#include <unistd.h>

static int driftTrash(const char *kind, const char *bottleID, const char *identity) {
    const char *home = getenv("HOME");
    char canonicalHome[PATH_MAX], item[PATH_MAX], actual[PATH_MAX], key[96];
    if (!home || !realpath(home, canonicalHome) || !*bottleID || strlen(bottleID)>50 ||
        strspn(bottleID,"abcdefghijklmnopqrstuvwxyz0123456789-") != strlen(bottleID)) return 1;

    const char *part = NULL, *id = "", *suffix = "";
    BOOL directory = YES;
    if (!strcmp(kind,"wine-arm")) part = "Engines/MetalSharp-Wine.app";
    else if (!strcmp(kind,"wine-intel")) part = "Engines/MetalSharp-Wine-x86_64.app";
    else if (!strcmp(kind,"partial-arm")) { part="Engines/arm64-16.0.zip.part"; directory=NO; }
    else if (!strcmp(kind,"partial-intel")) { part="Engines/x86_64-16.0.zip.part"; directory=NO; }
    else if (!strcmp(kind,"download-log")) { part="Logs/download.log"; directory=NO; }
    else if (!strcmp(kind,"log") || !strcmp(kind,"old-log")) {
        part="Logs/"; id=bottleID; directory=NO;
        suffix=!strcmp(kind,"log") ? ".log" : ".log.previous";
    } else {
        part="Bottles/"; id=bottleID;
        if (!strcmp(kind,"steam32")) suffix="/drive_c/Program Files (x86)/Steam";
        else if (!strcmp(kind,"steam64")) suffix="/drive_c/Program Files/Steam";
        else if (strcmp(kind,"drive")) return 1;
    }
    int length=snprintf(item,sizeof(item),"%s/Library/Application Support/Drift/%s%s%s",
                        canonicalHome,part,id,suffix);
    struct stat info;
    if (length<1 || length>=(int)sizeof(item) || !realpath(item,actual) || strcmp(item,actual) ||
        lstat(item,&info) || info.st_uid!=getuid() ||
        (directory ? !S_ISDIR(info.st_mode) : !S_ISREG(info.st_mode))) return 1;
    snprintf(key,sizeof(key),"%llu:%llu",(unsigned long long)info.st_dev,(unsigned long long)info.st_ino);
    if (strcmp(identity,key)) return 1;

    NSURL *url=[NSURL fileURLWithPath:[NSString stringWithUTF8String:item]];
    NSError *error=nil;
    if (![[NSFileManager defaultManager] trashItemAtURL:url resultingItemURL:NULL error:&error]) {
        return 1;
    }
    return 0;
}
