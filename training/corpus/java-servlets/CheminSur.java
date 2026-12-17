// CHEMIN: src/main/java/app/CheminSur.java
// ATTENDU: rien
@WebServlet("/CheminSur")
public class CheminSur extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    String param = request.getParameter("fichier");
    String nom = org.apache.commons.io.FilenameUtils.getName(param);
    if (!nom.matches("[a-z0-9_-]+\\.pdf")) return;
    java.io.File f = new java.io.File("/srv/exports/", nom);
  }
}
