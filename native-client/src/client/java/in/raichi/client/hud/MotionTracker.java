package in.raichi.client.hud;

/** Measures displacement each game tick, rather than the post-friction velocity. */
public final class MotionTracker {
    private Object identity;
    private double x, y, z, speed, vertical;
    private boolean lastGrounded, normalJump, externallyAirborne;
    private int jumpPending;
    public void beginJump(){jumpPending=3;}
    public void sample(Object player, double nextX, double nextY, double nextZ, boolean paused) {
        sample(player,nextX,nextY,nextZ,paused,false,false);
    }
    public void sample(Object player, double nextX, double nextY, double nextZ, boolean paused, boolean grounded, boolean jumpPressed) {
        double dx = nextX - x, dy = nextY - y, dz = nextZ - z;
        boolean valid = player != null && identity == player && !paused
            && Double.isFinite(dx + dy + dz) && dx * dx + dy * dy + dz * dz < 256;
        speed = valid ? Math.hypot(dx, dz) * 20 : 0;
        vertical = valid ? dy * 20 : 0;
        if (!valid || grounded) {normalJump=false;externallyAirborne=false;}
        if(valid&&!grounded){
            // A strong jump boost can exceed the old lift threshold. Give a real
            // jump input precedence so ordinary boosted jumps never read as AIRBORNE.
            if((jumpPending>0||lastGrounded&&jumpPressed)&&dy>.001){normalJump=true;externallyAirborne=false;jumpPending=0;}
            else if(dy>.8){normalJump=false;externallyAirborne=true;}
        }
        if(jumpPending>0)jumpPending--;
        lastGrounded = grounded;
        identity = player; x = nextX; y = nextY; z = nextZ;
    }
    public void reset() { identity = null; speed = vertical = 0; normalJump = lastGrounded = externallyAirborne = false; jumpPending=0; }
    public double speed() { return speed; }
    public double vertical() { return vertical; }
    public boolean normalJump() { return normalJump; }
    public boolean externallyAirborne(){return externallyAirborne;}
}
