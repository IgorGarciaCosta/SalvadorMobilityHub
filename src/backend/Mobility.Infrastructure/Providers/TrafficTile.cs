namespace Mobility.Infrastructure.Providers;

public readonly record struct TrafficTile(int Z, int X, int Y)
{
    public const int MinZoom = 10;
    public const int MaxZoom = 16;

    // Bound requests to Salvador and its immediate surroundings, not the entire world.
    public const double West = -38.75;
    public const double East = -38.23;
    public const double South = -13.12;
    public const double North = -12.72;

    public bool IsInCoverage()
    {
        if (Z is < MinZoom or > MaxZoom) return false;
        int size = 1 << Z;
        if (X < 0 || Y < 0 || X >= size || Y >= size) return false;

        double left = X * 360.0 / size - 180;
        double right = (X + 1) * 360.0 / size - 180;
        double top = Latitude(Y, size);
        double bottom = Latitude(Y + 1, size);
        return left <= East && right >= West && bottom <= North && top >= South;
    }

    private static double Latitude(int y, int size) =>
        Math.Atan(Math.Sinh(Math.PI * (1 - 2.0 * y / size))) * 180 / Math.PI;
}
